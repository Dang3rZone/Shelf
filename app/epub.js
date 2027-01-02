// The open EPUB, laid out with a look. Its sound counts as one, from the first file to the last.
const {book} = globalThis.__ps5ReactNative;

/** {pages, chapters, ...} of a book, or {error}. One with sound has `parts` for useSound, and how many `sentences` they say. */
export function openEpub(file, look) {
  let opened;
  try {
    opened = book.open(file.path, look);
  } catch ({message}) {
    return {error: message};
  }
  let seconds = 0;
  const parts = opened.sounds.map((length, number) => {
    const start = seconds;
    seconds += length;
    return {start, get path() { return book.sound(number); }};
  });
  const said = sentence => {
    const [part, start] = book.clip(sentence);
    return parts[part].start + start;
  };

  return {
    ...opened, parts, seconds, said, // the second a sentence starts
    /** [sentence, page] of a second, or of one in the part that's playing. */
    heard: (at, part = parts.findLastIndex(({start}) => start <= at)) => book.follow(part, at - parts[part].start),
    /** The second the first sentence of a page starts. */
    saidOn: page => said(book.sentence(page)),
  };
}
