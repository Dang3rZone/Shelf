// An ebook and its audiobook that are two files: which ones belong together, and where one is in the other.

const nameOf = path => path.replace(/\.(epub|m4b|m4a|mp3)$/i, '').toLowerCase();
const folderOf = path => nameOf(path.replace(/\/[^/]*$/, ''));

/**
 * The books, with an ebook and an audiobook as one when they have the same name, or when the ebook is the only one in
 * the audiobook's folder. `apart` has the `pair` of the ones that stay two books. An EPUB with its own sound needs no other.
 */
export function pairUp(books, apart) {
  const sounds = new Map(books.filter(({text}) => !text).map(book => [nameOf(book.path), book]));
  const texts = books.filter(({text, sound}) => text && !sound);
  const changed = new Map(); // what takes the place of a book, null for nothing
  for (const text of texts) {
    const folder = folderOf(text.path);
    const alone = sounds.has(folder) && texts.filter(({path}) => folderOf(path) === folder).length === 1;
    const name = [nameOf(text.path), alone && folder].find(name => sounds.has(name));
    if (!name) continue;
    const audio = sounds.get(name), pair = text.path.replace(/^.*?\/shelf\//, '');
    sounds.delete(name);
    changed.set(text, apart.includes(pair) ? {...text, pair} : {...text, pair, audio, seconds: audio.seconds});
    changed.set(audio, apart.includes(pair) ? {...audio, pair} : null);
  }
  return books.map(book => changed.has(book) ? changed.get(book) : book).filter(Boolean);
}

const NUMBERS = new Map([
  ...'one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen'
    .split(' ').map((word, index) => [word, index + 1]),
  ...'uno dos tres cuatro cinco seis siete ocho nueve diez once doce trece catorce quince dieciseis diecisiete dieciocho diecinueve'
    .split(' ').map((word, index) => [word, index + 1]),
  ...'uno dos tres cuatro cinco seis siete ocho nueve'.split(' ').map((word, index) => [`veinti${word}`, index + 21]),
  ...'twenty thirty forty fifty sixty seventy eighty ninety'.split(' ').map((word, index) => [word, index * 10 + 20]),
  ...'veinte treinta cuarenta cincuenta sesenta setenta ochenta noventa'.split(' ').map((word, index) => [word, index * 10 + 20]),
]);
const ROMAN = {i: 1, v: 5, x: 10, l: 50, c: 100};

// 12 from "12", "xii", "twelve" or "doce", and nothing from any other word.
function numberOf(word) {
  if (/^\d+$/.test(word)) return Number(word);
  if (/^[ivxlc]+$/.test(word)) return [...word].reduce((sum, letter, place) => (
    sum + (ROMAN[letter] < ROMAN[word[place + 1]] ? -ROMAN[letter] : ROMAN[letter])), 0);
  return NUMBERS.get(word);
}

// A chapter's title without accents, capitals and signs, and its number: "Chapter Twenty-One: Home" is 21.
function read(title) {
  const words = title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().match(/[a-z\d]+/g) ?? [];
  const named = words.findIndex(word => /^(chapter|capitulo|chap|cap)$/.test(word));
  const [first, ...more] = words.slice(named + 1).filter(word => word !== 'y');
  let number = numberOf(first ?? '');
  if (number >= 20 && number % 10 === 0 && numberOf(more[0] ?? '') < 10 && !/\d/.test(first)) number += numberOf(more.shift());
  // A word is only a number after "chapter" or by itself: "One Night" and "I, Claudius" aren't.
  if (named < 0 && more.length && !/^\d+$/.test(first) && !/^\s*[ivxlc]+\s*[.:]/i.test(title)) number = undefined;
  return {text: words.join(' '), number};
}

// The [page, second] of the chapters that are in both, in order, or none when too few are to believe it.
function match(pages, seconds, chapters, heard) {
  const texts = chapters.map(([title, , page]) => ({...read(title), at: page, share: page / pages}));
  const sounds = heard.map(({title, start}) => ({...read(title), at: start, share: start / seconds}));
  const same = (a, b) => Math.abs(a.share - b.share) < 0.1 && (a.text && a.text === b.text || a.number && a.number === b.number);
  // The longest list of them in the order of both.
  const best = Array.from({length: texts.length + 1}, () => Array(sounds.length + 1).fill(0));
  for (let a = texts.length - 1; a >= 0; --a)
    for (let b = sounds.length - 1; b >= 0; --b)
      best[a][b] = same(texts[a], sounds[b]) ? best[a + 1][b + 1] + 1 : Math.max(best[a + 1][b], best[a][b + 1]);
  const found = [];
  for (let a = 0, b = 0; a < texts.length && b < sounds.length;) {
    if (same(texts[a], sounds[b])) found.push([texts[a++].at, sounds[b++].at]);
    else if (best[a + 1][b] >= best[a][b + 1]) ++a;
    else ++b;
  }
  return found.length > 1 && found.length >= Math.min(texts.length, sounds.length) / 2 ? found : [];
}

/**
 * Lines up an ebook {pages, chapters} with its audiobook {seconds, chapters}. Both ways it gives the start of the same
 * chapter, or about the same place when the chapters don't match. `own` is where you were in the other one. It's kept when
 * it's in that chapter or as near as this can tell.
 */
export function lineUp({pages, chapters}, audio) {
  const found = match(pages, audio.seconds, chapters, audio.chapters);
  const near = Math.max(0.01, 1 / pages); // of the book
  const cross = (marks, size, otherSize) => (from, own) => {
    if (!marks.length) {
      const guess = from / size * otherSize;
      return Math.abs(own - guess) < near * otherSize ? own : guess;
    }
    const chapter = marks.findLastIndex(([start]) => start <= from);
    const start = marks[chapter]?.[1] ?? 0, end = marks[chapter + 1]?.[1] ?? Infinity;
    return own >= start && own < end ? own : start;
  };
  const toPage = cross(found.map(([page, at]) => [at, page]), audio.seconds, pages);
  return {toAt: cross(found, pages, audio.seconds), toPage: (at, own) => Math.min(Math.round(toPage(at, own)), pages - 1)};
}
