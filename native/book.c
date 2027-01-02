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

// From mupdf.patch.
int64_t fz_stored_zip_entry(fz_context *ctx, fz_archive *arch, const char *name, int64_t *size);

// The page of DESIGN.md. It's parsed after the book's own styles, so it wins over them.
static const char STYLE[] =
    "@page{margin:1.5em %gem} body{margin:0;line-height:1.5} *{color:#%06X!important;background-color:transparent!important}"
    "a[href],a[href] *{color:#%06X!important}";
static const char SANS[] = "*{font-family:sans-serif!important} pre,code,kbd,samp,tt{font-family:monospace!important}";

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
static book_chapter *chapters;
static int chapter_count;
static fz_html_flow **words; // the last ones looked for
static int word_count;
static book_look look;
static float paper[3];
static char font_folder[1024];

// Books get Literata for every font they don't bring, or Atkinson Hyperlegible for all of it, except for code.
static fz_font *load_font(fz_context *c, const char *name, int bold, int italic, int exact_metrics) {
  static const char *const STYLES[] = {"Regular", "Italic", "Bold", "BoldItalic"};
  char path[sizeof font_folder + 32];
  (void)exact_metrics;
  if (!strcmp(name, "monospace")) return NULL;
  snprintf(path, sizeof path, "%s/%s-%s.ttf", font_folder, look.sans ? "AtkinsonHyperlegible" : "Literata",
           STYLES[bold * 2 + italic]);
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

// Reads the table of contents, without the links that leave the book.
static void read_chapters(const fz_outline *from, int level) {
  for (; from; from = from->next) {
    const fz_location place = from->uri ? fz_resolve_link_dest(ctx, book, from->uri).loc : from->page;
    if (from->title && place.page >= 0) {
      chapters = fz_realloc_array(ctx, chapters, chapter_count + 1, book_chapter);
      chapters[chapter_count++] =
          (book_chapter){fz_pool_strdup(ctx, pool, from->title), level, fz_page_number_from_location(ctx, book, place)};
    }
    read_chapters(from->down, level + 1);
  }
}

int book_open(const char *path, const char *fonts, const book_look *wanted, int *sounds, int *sentences, char *error,
              int error_size) {
  int pages = 0;
  char style[1024];
  fz_outline *outline = NULL;
  fz_var(outline);
  book_close();
  ctx = fz_new_context(NULL, NULL, FZ_STORE_DEFAULT);
  if (!ctx) {
    snprintf(error, error_size, "out of memory");
    return 0;
  }
  look = *wanted;
  for (int i = 0; i < 3; ++i) paper[i] = (look.paper >> (16 - 8 * i) & 0xFF) / 255.0f;
  snprintf(style, sizeof style, STYLE, look.margin, look.ink, look.link);
  if (look.sans) strcat(style, SANS);
  snprintf(font_folder, sizeof font_folder, "%s", fonts);
  fz_try(ctx) {
    fz_register_document_handler(ctx, &epub_document_handler);
    fz_install_load_system_font_funcs(ctx, load_font, NULL, NULL);
    book = fz_open_document(ctx, path);
    fz_style_document(ctx, book, 1, style);
    fz_layout_document(ctx, book, look.width, look.height, look.em);
    pages = fz_count_pages(ctx, book);
    if (!pages) fz_throw(ctx, FZ_ERROR_FORMAT, "the book has no pages");
    zip = fz_open_zip_archive(ctx, path);
    pool = fz_new_pool(ctx);
    read_clips();
    *sounds = clip_count ? clips[clip_count - 1].sound + 1 : 0;
    *sentences = clip_count;
    outline = fz_load_outline(ctx, book);
    read_chapters(outline, 0);
  }
  fz_always(ctx) fz_drop_outline(ctx, outline);
  fz_catch(ctx) {
    pages = failed(error, error_size);
    book_close();
  }
  return pages;
}

int book_chapters(const book_chapter **list) {
  *list = chapters;
  return chapter_count;
}

// The first clip of an audio file.
static int first_clip(int sound) {
  int first = 0;
  while (clips[first].sound < sound) ++first;
  return first;
}

double book_sound_length(int sound) {
  double length = 0;
  for (int i = first_clip(sound); i < clip_count && clips[i].sound == sound; ++i)
    length = fz_max(length, clips[i].end < INFINITY ? clips[i].end : clips[i].start);
  return length;
}

int book_stored_sound(int sound, long long *start, long long *end) {
  int64_t place = 0, size = 0;
  fz_var(place);
  fz_try(ctx) place = fz_stored_zip_entry(ctx, zip, clips[first_clip(sound)].audio, &size);
  fz_catch(ctx) fz_ignore_error(ctx);
  *start = place;
  *end = place + size;
  return place > 0;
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

// Collects the words inside the element `id`, or every word and picture if it's NULL, in reading order.
static void find_words(fz_html_box *box, const char *id) {
  for (; box; box = box->next) {
    if (box->type != BOX_FLOW) {
      find_words(box->down, id);
      continue;
    }
    for (fz_html_flow *word = box->u.flow.head; word; word = word->next) {
      fz_html_box *element = word->box;
      if (word->type != FLOW_WORD && (id || word->type != FLOW_IMAGE)) continue;
      while (id && element && !(element->id && !strcmp(element->id, id))) element = element->up;
      if (!element) continue;
      words = fz_realloc_array(ctx, words, word_count + 1, fz_html_flow *);
      words[word_count++] = word;
    }
  }
}

static int page_in_chapter(const fz_html_flow *word, const fz_page *page) {
  return (int)(word->y / ((const epub_page *)page)->html->page_h);
}

static void find_all_words(const fz_page *page) {
  word_count = 0;
  find_words(((const epub_page *)page)->html->tree.root, NULL);
}

int book_place(int number, int *chapter, int *word, int *letters, int *usual, char *error, int error_size) {
  int found = 1, all = 0;
  fz_page *page = NULL;
  fz_var(page);
  fz_try(ctx) {
    const fz_location place = fz_location_from_page_number(ctx, book, number);
    page = fz_load_chapter_page(ctx, book, place.chapter, place.page);
    find_all_words(page);
    *chapter = place.chapter;
    *word = -1;
    *letters = 0;
    for (int i = 0; i < word_count; ++i) {
      const int on = page_in_chapter(words[i], page), size = words[i]->type == FLOW_WORD ? strlen(words[i]->content.text) : 0;
      if (on >= place.page && *word < 0) *word = i;
      if (on == place.page) *letters += size;
      all += size;
    }
    if (*word < 0) *word = fz_maxi(word_count - 1, 0);
    *usual = all / fz_count_chapter_pages(ctx, book, place.chapter);
  }
  fz_always(ctx) fz_drop_page(ctx, page);
  fz_catch(ctx) found = failed(error, error_size);
  return found;
}

int book_find(int chapter, int word) {
  int number = 0;
  fz_page *page = NULL;
  fz_var(page);
  fz_try(ctx) {
    fz_location place = {fz_clampi(chapter, 0, fz_count_chapters(ctx, book) - 1), 0};
    page = fz_load_chapter_page(ctx, book, place.chapter, 0);
    find_all_words(page);
    if (word_count) place.page = page_in_chapter(words[fz_clampi(word, 0, word_count - 1)], page);
    number = fz_page_number_from_location(ctx, book, place);
  }
  fz_always(ctx) fz_drop_page(ctx, page);
  fz_catch(ctx) fz_ignore_error(ctx);
  return number;
}

static void tell_links(const fz_link *link, void (*found)(const book_link *, void *), void *user) {
  if (!link) return;
  tell_links(link->next, found, user); // MuPDF lists them from the last to the first
  if (!fz_is_external_link(ctx, link->uri))
    found(&(book_link){link->uri, link->rect.x0, link->rect.y0, link->rect.x1, link->rect.y1}, user);
}

void book_links(int number, void (*found)(const book_link *, void *), void *user) {
  fz_page *page = NULL;
  fz_link *links = NULL;
  fz_var(page);
  fz_var(links);
  fz_try(ctx) {
    page = fz_load_page(ctx, book, number);
    links = fz_load_links(ctx, page);
    tell_links(links, found, user);
  }
  fz_always(ctx) {
    fz_drop_link(ctx, links);
    fz_drop_page(ctx, page);
  }
  fz_catch(ctx) fz_ignore_error(ctx);
}

int book_resolve(const char *uri) {
  int page = -1;
  fz_try(ctx) {
    const fz_location place = fz_resolve_link_dest(ctx, book, uri).loc;
    if (place.page >= 0) page = fz_page_number_from_location(ctx, book, place);
  }
  fz_catch(ctx) fz_ignore_error(ctx);
  return page;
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
  // A little early, since the time a sentence starts at can come back a hair before it.
  while (now + 1 < clip_count && clips[now + 1].sound == sound && clips[now + 1].start <= time + 0.01) ++now;
  fz_try(ctx) {
    fz_location place = fz_resolve_link_dest(ctx, book, clips[now].text).loc;
    // No timing says when the voice reaches the next page, so take it from how much of the sentence comes before it.
    const double heard = (time - clips[now].start) / (clips[now].end - clips[now].start);
    size_t letters = 0, before = 0;
    loaded = fz_load_chapter_page(ctx, book, place.chapter, place.page);
    find_sentence(loaded, now);
    for (int i = 0; i < word_count; ++i) letters += strlen(words[i]->content.text);
    for (int i = 0; i < word_count && before <= heard * letters; ++i) {
      place.page = page_in_chapter(words[i], loaded);
      before += strlen(words[i]->content.text);
    }
    *sentence = now;
    *page = fz_page_number_from_location(ctx, book, place);
  }
  fz_always(ctx) fz_drop_page(ctx, loaded);
  fz_catch(ctx) found = failed(error, error_size);
  return found;
}

// The page a sentence starts on.
static int page_of_sentence(int sentence) {
  return fz_page_number_from_location(ctx, book, fz_resolve_link_dest(ctx, book, clips[sentence].text).loc);
}

int book_sentence(int page) {
  int before = 0, after = clip_count - 1; // it's one of these or between them
  fz_var(before);
  fz_var(after);
  fz_try(ctx) {
    while (before < after) {
      const int middle = (before + after) / 2;
      if (page_of_sentence(middle) < page) before = middle + 1;
      else after = middle;
    }
  }
  fz_catch(ctx) fz_ignore_error(ctx);
  return after;
}

void book_clip(int sentence, int *sound, double *start) {
  *sound = clips[sentence].sound;
  *start = clips[sentence].start;
}

static void fill(fz_device *device, const fz_path *path, const float *colour, float alpha) {
  fz_fill_path(ctx, device, path, 0, fz_identity, fz_device_rgb(ctx), colour, alpha, fz_default_color_params);
}

// Dims a drawn page except for a sentence, which is underlined.
static void light_up(fz_page *page, int sentence, fz_device *device) {
  const fz_html *html = ((epub_page *)page)->html;
  const float top = ((epub_page *)page)->number * html->page_h, line = look.height * 4 / 960.0f;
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
      fz_rectto(ctx, whole, 0, 0, look.width, look.height);
      fill(device, whole, paper, 1 - DIMMED);
      fz_clip_path(ctx, device, lit, 0, fz_identity, fz_infinite_rect);
      fill(device, whole, paper, 1);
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
    pixmap = fz_new_pixmap_with_data(ctx, fz_device_bgr(ctx), look.width, look.height, NULL, 1, look.width * 4, pixels);
    fz_fill_pixmap_with_color(ctx, pixmap, fz_device_rgb(ctx), paper, fz_default_color_params);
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
  fz_free(ctx, chapters);
  fz_drop_pool(ctx, pool);
  fz_drop_archive(ctx, zip);
  fz_drop_document(ctx, book);
  fz_drop_context(ctx);
  words = NULL;
  clips = NULL;
  clip_count = 0;
  chapters = NULL;
  chapter_count = 0;
  pool = NULL;
  zip = NULL;
  book = NULL;
  ctx = NULL;
}
