#include "book.h"

#include <mupdf/fitz.h>
#include <stdio.h>
#include <string.h>

// Registered alone, so the linker leaves out every other format.
extern fz_document_handler epub_document_handler;

// The page of DESIGN.md. It's parsed after the book's own styles, so it wins over them.
static const float PAGE_COLOUR[] = {0xEA / 255.0f, 0xE4 / 255.0f, 0xD9 / 255.0f};
static const char STYLE[] = "@page{margin:1.5em} body{margin:0;color:#1F1B17;line-height:1.5}";

static fz_context *ctx;
static fz_document *book;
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

int book_open(const char *path, const char *fonts, int width, int height, float em, char *error, int error_size) {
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
  }
  fz_catch(ctx) {
    snprintf(error, error_size, "%s", fz_caught_message(ctx));
    fz_ignore_error(ctx);
    book_close();
  }
  return pages;
}

int book_draw(int number, void *pixels, char *error, int error_size) {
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
    fz_close_device(ctx, device);
  }
  fz_always(ctx) {
    fz_drop_device(ctx, device);
    fz_drop_pixmap(ctx, pixmap);
    fz_drop_page(ctx, page);
  }
  fz_catch(ctx) {
    snprintf(error, error_size, "%s", fz_caught_message(ctx));
    fz_ignore_error(ctx);
    drawn = 0;
  }
  return drawn;
}

void book_close(void) {
  fz_drop_document(ctx, book);
  fz_drop_context(ctx);
  book = NULL;
  ctx = NULL;
}
