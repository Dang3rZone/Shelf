// Lays out a book in every way Shelf can and prints what it gives, with tabs between the columns and a letter for each
// kind of line. W starts a way: width, height, text size, sans, paper and ink. The rest is in test/read.py.
#include "../native/book.c"

enum { MOST = 1000 };
static uint32_t picture[960 * 1716];
static struct { int chapter, word; } places[MOST]; // of each page of the first way
static int place_count;

static void print_link(const book_link *link, void *page) {
  printf("K\t%d\t%s\t%.0f\t%.0f\t%.0f\t%.0f\n", *(int *)page, link->uri, link->left, link->top, link->right, link->bottom);
}

static void print_page(int page) {
  int left = look.width, top = look.height, right = -1, bottom = -1;
  char error[256];
  fz_stext_options options = {0};
  fz_stext_page *text = fz_new_stext_page_from_page_number(ctx, book, page, &options);
  for (fz_stext_block *block = text->first_block; block; block = block->next) {
    if (block->type != FZ_STEXT_BLOCK_TEXT) continue;
    for (fz_stext_line *line = block->u.t.first_line; line; line = line->next) {
      printf("T\t%d\t%.0f\t%.0f\t%.0f\t%.0f\t%s\t", page, line->bbox.x0, line->bbox.y0, line->bbox.x1, line->bbox.y1,
             fz_font_name(ctx, line->first_char->font));
      for (fz_stext_char *letter = line->first_char; letter; letter = letter->next) {
        const unsigned colour = letter->argb & 0xFFFFFF;
        char utf8[FZ_UTFMAX + 1] = "";
        if (colour != look.ink && colour != look.link) fputs("another colour", stdout);
        fz_runetochar(utf8, letter->c);
        fputs(utf8, stdout);
      }
      puts("");
    }
  }
  fz_drop_stext_page(ctx, text);
  if (!book_draw(page, -1, picture, error, sizeof error)) puts(error);
  for (int y = 0; y < look.height; ++y)
    for (int x = 0; x < look.width; ++x)
      if (picture[y * look.width + x] == 0xFF00FF00)
        left = fz_mini(left, x), top = fz_mini(top, y), right = fz_maxi(right, x), bottom = fz_maxi(bottom, y);
  if (right >= 0) printf("P\t%d\t%d\t%d\t%d\t%d\n", page, left, top, right, bottom);
  book_links(page, print_link, &page);
}

int main(int argc, char **argv) {
  static const float SIZES[] = {52, 44, 60, 72}, MARGINS[] = {1.5, 0.75, 4};
  (void)argc;
  for (int way = 0; way < 16; ++way) {
    const int two = way / 4 % 2, sans = way / 8, dark = way % 2;
    const book_look wanted = {two ? 846 : 1716, 960, SIZES[way % 4] * (two ? 0.65 : 1), MARGINS[way % 3], sans,
                              dark ? 0x1B1D1F : 0xEAE4D9, dark ? 0xD9D4CA : 0x1F1B17, 0xC8793A};
    char error[256];
    int sounds, sentences, letters, usual;
    const int pages = book_open(argv[1], argv[2], &wanted, &sounds, &sentences, error, sizeof error);
    if (!pages) return fprintf(stderr, "%s\n", error), 1;
    printf("W\t%d\t%d\t%.1f\t%d\t%06X\t%06X\t%d\n", wanted.width, wanted.height, wanted.em, sans, wanted.paper, wanted.ink, pages);
    const book_chapter *chapter;
    for (int count = book_chapters(&chapter); count--; ++chapter)
      printf("C\t%s\t%d\t%d\n", chapter->title, chapter->level, chapter->page);
    for (int page = 0; page < pages; ++page) {
      int file, word;
      print_page(page);
      if (!book_place(page, &file, &word, &letters, &usual, error, sizeof error)) return fprintf(stderr, "%s\n", error), 1;
      printf("L\t%d\t%d\t%d\t%d\t%d\n", page, book_find(file, word), letters, file, word);
      if (!way && page < MOST) places[place_count].chapter = file, places[place_count++].word = word;
    }
    for (int place = 0; place < place_count; ++place) printf("F\t%d\t%d\n", place, book_find(places[place].chapter, places[place].word));
    printf("R\t%d\t%d\t%d\n", book_resolve("OEBPS/c.xhtml#note"), book_resolve("OEBPS/a.xhtml#end"), book_resolve("OEBPS/gone.xhtml"));
  }
  book_close();
}
