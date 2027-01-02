// Prints what the shelf knows about each file, with tabs between the columns: file, title, author, seconds, if it has
// sound, its chapters, then the cover's width, height and middle pixel in 414x620 and the middle pixel of its backdrop.
#define _GNU_SOURCE
#include "../native/shelf.h"

#include <stdio.h>
#include <string.h>

enum { WIDTH = 414, HEIGHT = 620 };

int main(int argc, char **argv) {
  static uint32_t pixels[WIDTH * HEIGHT];
  for (int i = 1; i < argc; ++i) {
    shelf_book book = {0};
    int width = WIDTH, height = HEIGHT, middle = WIDTH * (HEIGHT / 2) + WIDTH / 2;
    void (*read)(const char *, int, shelf_book *) = strcasestr(argv[i], ".epub") ? shelf_read_epub : shelf_read_audio;
    read(argv[i], 0, &book);
    printf("%s\t%s\t%s\t%.0f\t%d\t", strrchr(argv[i], '/') + 1, book.title, book.author, book.seconds, book.sound);
    for (int c = 0; c < book.chapter_count; ++c) printf("%.0f %s/", book.chapters[c].start, book.chapters[c].title);
    read(argv[i], 1, &book);
    if (shelf_draw(book.cover, book.cover_size, 0, &width, &height, pixels)) {
      printf("\t%d\t%d\t%08X", width, height, pixels[width * (height / 2) + width / 2]);
      width = WIDTH, height = HEIGHT;
      shelf_draw(book.cover, book.cover_size, 1, &width, &height, pixels);
      printf("\t%08X", pixels[middle]);
    }
    puts("");
  }
}
