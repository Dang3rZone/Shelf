#include "book.h"

#include "epub.h"
#include "html-imp.h" // MuPDF's own, for where it put every word

#include <errno.h>
#include <fcntl.h>
#include <math.h>
#include <mupdf/fitz.h>
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <unistd.h>

// Registered alone, so the linker leaves out every other format.
extern fz_document_handler epub_document_handler;

// The page of DESIGN.md. It's parsed after the book's own styles, so it wins over them.
static const float PAGE_COLOUR[] = {0xEA / 255.0f, 0xE4 / 255.0f, 0xD9 / 255.0f};
static const char STYLE[] = "@page{margin:1.5em} body{margin:0;color:#1F1B17;line-height:1.5}";

static const float COPPER[] = {0xC8 / 255.0f, 0x79 / 255.0f, 0x3A / 255.0f};
static const float DIMMED = 0.38f; // how much is left of the text around the spoken sentence

// Where the sound of a sentence is, in seconds. `text` is its chapter and id: chapter.xhtml#id.
typedef struct {
  char *text, *audio;
  int sound;
  double start, end;
} clip;

// The start of epub_page in MuPDF's epub-doc.c.
typedef struct {
  fz_page super;
  void *chapter;
  int number;
  fz_html *html;
} epub_page;

enum { T, R, B, L }; // MuPDF's order for the sides of a margin

static fz_context *ctx;
static fz_document *book;
static fz_archive *zip;
static fz_pool *pool; // the strings of the clips
static clip *clips;
static int clip_count;
static fz_html_flow **words; // of the last sentence looked for
static int word_count;
static int page_width, page_height;
static char font_folder[1024];

// Books get Literata for every font they don't bring, except for code.
static fz_font *load_font(fz_context *c, const char *name, int bold, int italic, int exact_metrics) {
  static const char *const STYLES[] = {"Regular", "Italic", "Bold", "BoldItalic"};
  char path[sizeof font_folder + 32];
  (void)exact_metrics;
  if (!strcmp(name, "monospace")) return NULL;
  snprintf(path, sizeof path, "%s/Literata-%s.ttf", font_folder, STYLES[bold * 2 + italic]);
  return fz_new_font_from_file(c, NULL, path, 0, 0);
}

static int failed(char *error, int error_size) {
  snprintf(error, error_size, "%s", fz_caught_message(ctx));
  fz_ignore_error(ctx);
  return 0;
}

double epub_seconds(const char *clock, double missing) {
  double total = 0;
  char *rest;
  if (!clock) return missing;
  for (;; clock = rest + 1) {
    total = total * 60 + strtod(clock, &rest);
    if (*rest != ':') break;
  }
  return total * (!strcmp(rest, "ms") ? 0.001 : !strcmp(rest, "min") ? 60 : !strcmp(rest, "h") ? 3600 : 1);
}

void epub_resolve(fz_context *c, const char *from, const char *href, char *name, size_t size) {
  if (!href) fz_throw(c, FZ_ERROR_FORMAT, "%s names no file", from);
  fz_dirname(name, from, size);
  fz_strlcat(name, "/", size);
  fz_strlcat(name, href, size);
  fz_cleanname(fz_urldecode(name));
}

static char *resolve(const char *from, const char *href) {
  char name[2048];
  epub_resolve(ctx, from, href, name, sizeof name);
  return fz_pool_strdup(ctx, pool, name);
}

fz_xml *epub_package(fz_context *c, fz_archive *archive, char *name, size_t size) {
  fz_xml *container = fz_try_parse_xml_archive_entry(c, archive, "META-INF/container.xml", 0);
  const char *path = fz_xml_att(fz_xml_find_dfs(container, "rootfile", NULL, NULL), "full-path");
  const int named = !!path;
  if (named) fz_strlcpy(name, path, size);
  fz_drop_xml(c, container);
  return named ? fz_parse_xml_archive_entry(c, archive, name, 0) : NULL;
}

// Reads a Media Overlay, the SMIL file with the clips of a chapter.
static void read_overlay(const char *name) {
  fz_xml *smil = fz_parse_xml_archive_entry(ctx, zip, name, 0);
  fz_try(ctx) {
    for (fz_xml *par = fz_xml_find_dfs(smil, "par", NULL, NULL); par;
         par = fz_xml_find_next_dfs(par, "par", NULL, NULL)) {
      fz_xml *text = fz_xml_find_down(par, "text"), *audio = fz_xml_find_down(par, "audio");
      const clip *last = clip_count ? &clips[clip_count - 1] : NULL;
      clip next;
      if (!text || !audio) continue;
      next.text = resolve(name, fz_xml_att(text, "src"));
      if (!strchr(next.text, '#')) continue;
      next.audio = resolve(name, fz_xml_att(audio, "src"));
      next.sound = last ? last->sound + !!strcmp(last->audio, next.audio) : 0;
      next.start = epub_seconds(fz_xml_att(audio, "clipBegin"), 0);
      next.end = epub_seconds(fz_xml_att(audio, "clipEnd"), INFINITY);
      clips = fz_realloc_array(ctx, clips, clip_count + 1, clip);
      clips[clip_count++] = next;
    }
  }
  fz_always(ctx) fz_drop_xml(ctx, smil);
  fz_catch(ctx) fz_rethrow(ctx);
}

// Reads the clips of every chapter, in reading order. Most books have none.
static void read_clips(void) {
  char name[2048];
  fz_xml *package = epub_package(ctx, zip, name, sizeof name);
  fz_try(ctx) {
    for (fz_xml *ref = fz_xml_find_dfs(package, "itemref", NULL, NULL); ref; ref = fz_xml_find_next(ref, "itemref")) {
      fz_xml *chapter = fz_xml_find_dfs(package, "item", "id", fz_xml_att(ref, "idref"));
      const char *overlay = fz_xml_att(chapter, "media-overlay");
      if (overlay) read_overlay(resolve(name, fz_xml_att(fz_xml_find_dfs(package, "item", "id", overlay), "href")));
    }
  }
  fz_always(ctx) fz_drop_xml(ctx, package);
  fz_catch(ctx) fz_rethrow(ctx);
}

int book_open(const char *path, const char *fonts, int width, int height, float em, int *sounds, char *error,
              int error_size) {
  int pages = 0;
  book_close();
  ctx = fz_new_context(NULL, NULL, FZ_STORE_DEFAULT);
  if (!ctx) {
    snprintf(error, error_size, "out of memory");
    return 0;
  }
  page_width = width;
  page_height = height;
  snprintf(font_folder, sizeof font_folder, "%s", fonts);
  fz_try(ctx) {
    fz_register_document_handler(ctx, &epub_document_handler);
    fz_install_load_system_font_funcs(ctx, load_font, NULL, NULL);
    book = fz_open_document(ctx, path);
    fz_style_document(ctx, book, 1, STYLE);
    fz_layout_document(ctx, book, width, height, em);
    pages = fz_count_pages(ctx, book);
    if (!pages) fz_throw(ctx, FZ_ERROR_FORMAT, "the book has no pages");
    zip = fz_open_zip_archive(ctx, path);
    pool = fz_new_pool(ctx);
    read_clips();
    *sounds = clip_count ? clips[clip_count - 1].sound + 1 : 0;
  }
  fz_catch(ctx) {
    pages = failed(error, error_size);
    book_close();
  }
  return pages;
}

// The first clip of an audio file.
static int first_clip(int sound) {
  int first = 0;
  while (clips[first].sound < sound) ++first;
  return first;
}

int book_copy_sound(int sound, const char *path, char *error, int error_size) {
  static unsigned char block[1 << 20];
  fz_stream *from = NULL;
  size_t size;
  int to = -1, copied = 1;
  fz_var(from);
  fz_var(to);
  fz_try(ctx) {
    from = fz_open_archive_entry(ctx, zip, clips[first_clip(sound)].audio);
    // A new file, since a player can still have the last one open. MuPDF's own output writes 0.5 MB/s on the console.
    remove(path);
    to = open(path, O_WRONLY | O_CREAT | O_TRUNC, 0600);
    if (to < 0) fz_throw(ctx, FZ_ERROR_SYSTEM, "%s: %s", path, strerror(errno));
    while ((size = fz_read(ctx, from, block, sizeof block)))
      if (write(to, block, size) != (ssize_t)size) fz_throw(ctx, FZ_ERROR_SYSTEM, "%s: %s", path, strerror(errno));
  }
  fz_always(ctx) {
    if (to >= 0) close(to);
    fz_drop_stream(ctx, from);
  }
  fz_catch(ctx) copied = failed(error, error_size);
  return copied;
}

// Collects the words inside the element `id`, in reading order.
static void find_words(fz_html_box *box, const char *id) {
  for (; box; box = box->next) {
    if (box->type != BOX_FLOW) {
      find_words(box->down, id);
      continue;
    }
    for (fz_html_flow *word = box->u.flow.head; word; word = word->next) {
      fz_html_box *element = word->box;
      if (word->type != FLOW_WORD) continue;
      while (element && !(element->id && !strcmp(element->id, id))) element = element->up;
      if (!element) continue;
      words = fz_realloc_array(ctx, words, word_count + 1, fz_html_flow *);
      words[word_count++] = word;
    }
  }
}

// The words of a sentence, where `page` is any page of its chapter and has to stay open while they're used.
static void find_sentence(fz_page *page, int sentence) {
  word_count = 0;
  find_words(((epub_page *)page)->html->tree.root, strchr(clips[sentence].text, '#') + 1);
}

int book_follow(int sound, double time, int *sentence, int *page, char *error, int error_size) {
  int found = 1, now = first_clip(sound);
  fz_page *loaded = NULL;
  fz_var(loaded);
  while (now + 1 < clip_count && clips[now + 1].sound == sound && clips[now + 1].start <= time) ++now;
  fz_try(ctx) {
    fz_location place = fz_resolve_link_dest(ctx, book, clips[now].text).loc;
    // No timing says when the voice reaches the next page, so take it from how much of the sentence comes before it.
    const double heard = (time - clips[now].start) / (clips[now].end - clips[now].start);
    size_t letters = 0, before = 0;
    loaded = fz_load_chapter_page(ctx, book, place.chapter, place.page);
    find_sentence(loaded, now);
    for (int i = 0; i < word_count; ++i) letters += strlen(words[i]->content.text);
    for (int i = 0; i < word_count && before <= heard * letters; ++i) {
      place.page = (int)(words[i]->y / ((epub_page *)loaded)->html->page_h);
      before += strlen(words[i]->content.text);
    }
    *sentence = now;
    *page = fz_page_number_from_location(ctx, book, place);
  }
  fz_always(ctx) fz_drop_page(ctx, loaded);
  fz_catch(ctx) found = failed(error, error_size);
  return found;
}

static void fill(fz_device *device, const fz_path *path, const float *colour, float alpha) {
  fz_fill_path(ctx, device, path, 0, fz_identity, fz_device_rgb(ctx), colour, alpha, fz_default_color_params);
}

// Dims a drawn page except for a sentence, which is underlined.
static void light_up(fz_page *page, int sentence, fz_device *device) {
  const fz_html *html = ((epub_page *)page)->html;
  const float top = ((epub_page *)page)->number * html->page_h, line = page_height * 4 / 960.0f;
  const fz_html_flow *last = NULL;
  fz_rect box = fz_empty_rect;
  fz_path *whole = NULL, *lit = NULL, *underline = NULL;
  fz_var(whole);
  fz_var(lit);
  fz_var(underline);
  fz_try(ctx) {
    whole = fz_new_path(ctx);
    lit = fz_new_path(ctx);
    underline = fz_new_path(ctx);
    find_sentence(page, sentence);
    for (int i = 0; i < word_count; ++i) {
      const fz_html_flow *word = words[i];
      const float x = word->x + html->page_margin[L], y = word->y - top + html->page_margin[T];
      const fz_rect own = {x, y - word->h, x + word->w, y + 0.3f * word->h};
      if (word->y < top || word->y > top + html->page_h) continue;
      // Together with the words before it on the line, so the spaces are lit too.
      box = last && last->y == word->y ? fz_union_rect(box, own) : own;
      fz_rectto(ctx, lit, box.x0, box.y0, box.x1, box.y1);
      fz_rectto(ctx, underline, box.x0, box.y1, box.x1, box.y1 + line);
      last = word;
    }
    if (last) {
      fz_rectto(ctx, whole, 0, 0, page_width, page_height);
      fill(device, whole, PAGE_COLOUR, 1 - DIMMED);
      fz_clip_path(ctx, device, lit, 0, fz_identity, fz_infinite_rect);
      fill(device, whole, PAGE_COLOUR, 1);
      fz_run_page(ctx, page, device, fz_identity, NULL);
      fz_pop_clip(ctx, device);
      fill(device, underline, COPPER, 1);
    }
  }
  fz_always(ctx) {
    fz_drop_path(ctx, underline);
    fz_drop_path(ctx, lit);
    fz_drop_path(ctx, whole);
  }
  fz_catch(ctx) fz_rethrow(ctx);
}

int book_draw(int number, int sentence, void *pixels, char *error, int error_size) {
  fz_page *page = NULL;
  fz_pixmap *pixmap = NULL;
  fz_device *device = NULL;
  int drawn = 1;
  fz_var(page);
  fz_var(pixmap);
  fz_var(device);
  fz_try(ctx) {
    page = fz_load_page(ctx, book, number);
    // BGR with alpha in memory is ARGB in a little endian integer.
    pixmap = fz_new_pixmap_with_data(ctx, fz_device_bgr(ctx), page_width, page_height, NULL, 1, page_width * 4, pixels);
    fz_fill_pixmap_with_color(ctx, pixmap, fz_device_rgb(ctx), (float *)PAGE_COLOUR, fz_default_color_params);
    device = fz_new_draw_device(ctx, fz_identity, pixmap);
    fz_run_page(ctx, page, device, fz_identity, NULL);
    if (sentence >= 0) light_up(page, sentence, device);
    fz_close_device(ctx, device);
  }
  fz_always(ctx) {
    fz_drop_device(ctx, device);
    fz_drop_pixmap(ctx, pixmap);
    fz_drop_page(ctx, page);
  }
  fz_catch(ctx) drawn = failed(error, error_size);
  return drawn;
}

void book_close(void) {
  if (!ctx) return;
  fz_free(ctx, words);
  fz_free(ctx, clips);
  fz_drop_pool(ctx, pool);
  fz_drop_archive(ctx, zip);
  fz_drop_document(ctx, book);
  fz_drop_context(ctx);
  words = NULL;
  clips = NULL;
  clip_count = 0;
  pool = NULL;
  zip = NULL;
  book = NULL;
  ctx = NULL;
}
