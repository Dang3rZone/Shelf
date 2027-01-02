// Prints a book, with tabs between the columns. Without sound, its text, one line per run of a font: page, font and text.
// With sound, what shows every half second: audio file, time, sentence, page, where the copper line is and the lit letters.
// Then a word and numbers for each audio file (its length and where it is), sentence (its audio file and second, and the
// one heard a hair before it) and page (its first sentence).
#include "../native/book.c"

enum { WIDTH = 1716, HEIGHT = 960 }; // the app's page on a 1920x1080 screen
static uint32_t picture[HEIGHT][WIDTH];

static void print_letter(int letter) {
  char utf8[FZ_UTFMAX + 1] = "";
  fz_runetochar(utf8, letter);
  fputs(utf8, stdout);
}

// A letter is lit if the middle of it has the page's full ink. One without a width is joined to the one before it.
static int is_lit(const fz_stext_char *letter) {
  static int lit;
  const float width = letter->quad.ur.x - letter->quad.ul.x;
  if (!width) return lit;
  for (int y = letter->origin.y - letter->size * 0.9f; y < letter->origin.y + letter->size * 0.25f; ++y)
    for (int x = letter->quad.ul.x + width / 4; x < letter->quad.ur.x - width / 4; ++x)
      if ((picture[y][x] & 0xFF) < 60) return lit = 1;
  return lit = 0;
}

static void print_lit(int page) {
  int left = WIDTH, top = HEIGHT, right = 0, bottom = 0;
  fz_stext_options options = {0};
  fz_stext_page *text = fz_new_stext_page_from_page_number(ctx, book, page, &options);
  for (int y = 0; y < HEIGHT; ++y)
    for (int x = 0; x < WIDTH; ++x)
      if (picture[y][x] == 0xFFC8793A)
        left = fz_mini(left, x), top = fz_mini(top, y), right = fz_maxi(right, x), bottom = fz_maxi(bottom, y);
  printf("%d %d %d %d\t", left, top, right, bottom);
  for (fz_stext_block *block = text->first_block; block; block = block->next)
    for (fz_stext_line *line = block->u.t.first_line; line; line = line->next)
      for (fz_stext_char *letter = line->first_char; letter; letter = letter->next)
        if (is_lit(letter)) print_letter(letter->c);
  fz_drop_stext_page(ctx, text);
}

int main(int argc, char **argv) {
  char error[256];
  int sounds, sentences;
  (void)argc;
  const book_look look = {WIDTH, HEIGHT, 52, 1.5, 0, 0xEAE4D9, 0x1F1B17, 0x9A5520};
  const int pages = book_open(argv[1], argv[2], &look, &sounds, &sentences, error, sizeof error);
  if (!pages) return fprintf(stderr, "%s\n", error), 1;
  for (int step = 0; step < sounds * 120; ++step) {
    int sentence, page;
    if (!book_follow(step / 120, step % 120 / 2.0, &sentence, &page, error, sizeof error) ||
        !book_draw(page, sentence, picture, error, sizeof error))
      return fprintf(stderr, "%s\n", error), 1;
    printf("%d\t%.1f\t%d\t%d\t", step / 120, step % 120 / 2.0, sentence, page);
    print_lit(page);
    puts("");
  }
  for (int sound = 0; sound < sounds; ++sound) {
    long long start, end;
    const int stored = book_stored_sound(sound, &start, &end);
    printf("sound\t%.1f\t%d\t%lld\t%lld\n", book_sound_length(sound), stored, start, end);
  }
  for (int sentence = 0; sentence < sentences; ++sentence) {
    int sound, heard, page;
    double start;
    book_clip(sentence, &sound, &start);
    if (!book_follow(sound, start - 1e-9, &heard, &page, error, sizeof error)) return fprintf(stderr, "%s\n", error), 1;
    printf("sentence\t%d\t%.1f\t%d\n", sound, start, heard);
  }
  for (int page = 0; page < pages && sounds; ++page) printf("page\t%d\n", book_sentence(page));
  for (int page = 0; page < pages && !sounds; ++page) {
    fz_font *font = NULL;
    fz_stext_options options = {0};
    fz_stext_page *text = fz_new_stext_page_from_page_number(ctx, book, page, &options);
    for (fz_stext_block *block = text->first_block; block; block = block->next)
      for (fz_stext_line *line = block->u.t.first_line; line; line = line->next)
        for (fz_stext_char *character = line->first_char; character; character = character->next) {
          if (character->font != font) printf("\n%d\t%s\t", page + 1, fz_font_name(ctx, font = character->font));
          print_letter(character->c);
        }
    fz_drop_stext_page(ctx, text);
  }
  book_close();
}
