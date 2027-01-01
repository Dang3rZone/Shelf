// The open book. MuPDF lays it out and draws it, one book at a time and on one thread.
#pragma once

#ifdef __cplusplus
extern "C" {
#endif

// Lays out an EPUB for pages of width x height pixels with text of `em` pixels. `fonts` is the folder with Literata.
// Returns the number of pages, or 0 with the reason in `error`. `sounds` gets how many audio files read it aloud.
int book_open(const char *path, const char *fonts, int width, int height, float em, int *sounds, char *error,
              int error_size);

// Copies an audio file of the book, counted from 0, to `path`. Returns 0 with the reason in `error` if it can't.
int book_copy_sound(int sound, const char *path, char *error, int error_size);

// Finds the sentence heard `time` seconds into an audio file, and the page the voice is on.
// Returns 0 with the reason in `error` if it can't.
int book_follow(int sound, double time, int *sentence, int *page, char *error, int error_size);

// Draws a page, counted from 0, as width x height ARGB pixels, with a sentence of it lit up, or none if it's -1.
// Returns 0 with the reason in `error` if it can't.
int book_draw(int number, int sentence, void *pixels, char *error, int error_size);

void book_close(void);

#ifdef __cplusplus
}
#endif
