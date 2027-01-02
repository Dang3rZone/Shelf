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
  // The second a sentence starts, and the second the first one of a page does.
  const said = sentence => {
    const [part, start] = book.clip(sentence);
    return parts[part].start + start;
  };
  const saidOn = page => said(book.sentence(page));
  // [sentence, page] of a second, or of one in the part that's playing.
  const heard = (at, part = parts.findLastIndex(({start}) => start <= at)) => book.follow(part, at - parts[part].start);
  // The first word of a page, which stays the same in any look.
  const placeOn = page => {
    const [chapter, word] = book.place(page);
    return {chapter, word};
  };

  return {
    ...opened, look, parts, seconds, said, saidOn, heard, placeOn,
    placeAt: at => placeOn(heard(at)[1]),
    find: ({chapter, word}) => book.find(chapter, word),
    /** From a page to its sound and back, like lineUp. `own` is where you were in the sound, kept if it's on that page. */
    toAt: (page, own) => own !== undefined && heard(own)[1] === page ? own : saidOn(page),
    toPage: at => heard(at)[1],
  };
}
