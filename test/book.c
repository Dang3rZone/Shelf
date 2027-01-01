// Prints a book's text, one line per run of a font: page, font and text, with tabs between them.
#include "../native/book.c"

int main(int argc, char **argv) {
  char error[256];
  (void)argc;
  // The app's page on a 1920x1080 screen.
  const int pages = book_open(argv[1], argv[2], 1716, 960, 52, error, sizeof error);
  if (!pages) return fprintf(stderr, "%s\n", error), 1;
  for (int page = 0; page < pages; ++page) {
    fz_font *font = NULL;
    fz_stext_options options = {0};
    fz_stext_page *text = fz_new_stext_page_from_page_number(ctx, book, page, &options);
    for (fz_stext_block *block = text->first_block; block; block = block->next)
      for (fz_stext_line *line = block->u.t.first_line; line; line = line->next)
        for (fz_stext_char *character = line->first_char; character; character = character->next) {
          char utf8[FZ_UTFMAX + 1] = "";
          fz_runetochar(utf8, character->c);
          if (character->font != font) printf("\n%d\t%s\t", page + 1, fz_font_name(ctx, font = character->font));
          fputs(utf8, stdout);
        }
    fz_drop_stext_page(ctx, text);
  }
  book_close();
}
