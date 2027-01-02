// What the shelf shows about a book. Runs on a thread of its own, next to the open book.
#pragma once

#include <stddef.h>
#include <stdint.h>

#ifdef __cplusplus
extern "C" {
#endif

typedef struct {
  char title[256];
  double start; // in seconds
} shelf_chapter;

typedef struct {
  char title[256], album[256], author[256]; // empty when the file doesn't say
  double seconds;               // how long its sound is, 0 when the file doesn't say
  int sound;
  shelf_chapter *chapters;      // to free, and only for an audio file
  int chapter_count;
  unsigned char *cover; // the picture's file, to free, or NULL
  size_t cover_size;
} shelf_book;

// Both fill in what they find: the cover if it's wanted, and everything else if not.
void shelf_read_epub(const char *path, int want_cover, shelf_book *found);
void shelf_read_audio(const char *path, int want_cover, shelf_book *found);

// Draws a picture's file as ARGB pixels, as big as it fits in width x height, which get its own size.
// A `backdrop` fills them instead, blurred and dark. Returns 0 if it can't.
int shelf_draw(const unsigned char *file, size_t size, int backdrop, int *width, int *height, uint32_t *pixels);

#ifdef __cplusplus
}
#endif
