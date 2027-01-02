// The open book. MuPDF lays it out and draws it, one book at a time and on one thread.
#pragma once

#ifdef __cplusplus
extern "C" {
#endif

// Pages of width x height pixels, with text of `em` pixels and `margin` of them at its sides. Colours are 0xRRGGBB.
typedef struct {
  int width, height;
  float em, margin;
  int sans;
  unsigned paper, ink, link;
} book_look;

// A line of the table of contents, `level` being 0 for the ones that aren't inside another.
typedef struct {
  const char *title;
  int level, page;
} book_chapter;

// A part of a page that leads to `uri`, another place in the book.
typedef struct {
  const char *uri;
  float left, top, right, bottom;
} book_link;

// Lays out an EPUB. `fonts` is the folder with Literata and Atkinson Hyperlegible. Returns the number of pages, or 0 with
// the reason in `error`. `sounds` gets how many audio files read it aloud, and `sentences` how many sentences they say.
int book_open(const char *path, const char *fonts, const book_look *look, int *sounds, int *sentences, char *error,
              int error_size);

// The table of contents, until the book is closed. Returns how many lines it has.
int book_chapters(const book_chapter **list);

// Finds a page's place, which stays right when the book is laid out again: a file of the book and the first word on the
// page, counted from 0. `letters` gets how many bytes of text it has, and `usual` what a page of that file has.
// Returns 0 with the reason in `error` if it can't.
int book_place(int page, int *chapter, int *word, int *letters, int *usual, char *error, int error_size);

// The page with a place from book_place.
int book_find(int chapter, int word);

// Calls `found` with each link of a page to another place in the book, in reading order. A link that goes on to the next
// line comes in parts.
void book_links(int page, void (*found)(const book_link *link, void *user), void *user);

// The page a link leads to, or -1.
int book_resolve(const char *uri);

// How long an audio file is, counted from 0: to the end of the last sentence it says.
double book_sound_length(int sound);

// Finds the bytes of an audio file in the book's own file. Returns 0 if it's compressed in there.
int book_stored_sound(int sound, long long *start, long long *end);

// Copies an audio file of the book to `path`. Returns 0 with the reason in `error` if it can't.
int book_copy_sound(int sound, const char *path, char *error, int error_size);

// Finds the sentence heard `time` seconds into an audio file, and the page the voice is on.
// Returns 0 with the reason in `error` if it can't.
int book_follow(int sound, double time, int *sentence, int *page, char *error, int error_size);

// The first sentence that starts on a page or after it, or the last one of the book.
int book_sentence(int page);

// The audio file that says a sentence, and the second it starts at.
void book_clip(int sentence, int *sound, double *start);

// Draws a page, counted from 0, as width x height ARGB pixels, with a sentence of it lit up, or none if it's -1.
// Returns 0 with the reason in `error` if it can't.
int book_draw(int number, int sentence, void *pixels, char *error, int error_size);

void book_close(void);

#ifdef __cplusplus
}
#endif
