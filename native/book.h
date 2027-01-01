// The open book. MuPDF lays it out and draws it, one book at a time and on one thread.
#pragma once

#ifdef __cplusplus
extern "C" {
#endif

// Lays out an EPUB for pages of width x height pixels with text of `em` pixels. `fonts` is the folder with Literata.
// Returns the number of pages, or 0 with the reason in `error`.
int book_open(const char *path, const char *fonts, int width, int height, float em, char *error, int error_size);

// Draws a page, counted from 0, as width x height ARGB pixels. Returns 0 with the reason in `error` if it can't.
int book_draw(int number, void *pixels, char *error, int error_size);

void book_close(void);

#ifdef __cplusplus
}
#endif
