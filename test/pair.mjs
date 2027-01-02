// Checks app/pair.js: pair.mjs <a copy of it that Node reads as a module>.
import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';

const {lineUp, pairUp} = await import(pathToFileURL(process.argv[2]));

const text = (path, sound = false) => ({path: `/data/shelf/${path}`, text: true, sound, seconds: 0});
const audio = path => ({path: `/data/shelf/${path}`, text: false, sound: true, seconds: 60});
const names = (books, apart = []) => pairUp(books, apart).map(({path, audio}) => [path, audio?.path].filter(Boolean)
  .map(path => path.replace('/data/shelf/', '')).join(' + '));

assert.deepEqual(names([text('Heroes.epub'), audio('heroes.M4B')]), ['Heroes.epub + heroes.M4B'], 'the same name');
assert.deepEqual(names([audio('Vol. 1'), text('Vol. 1.epub')]), ['Vol. 1.epub + Vol. 1'], 'a folder with the name');
assert.deepEqual(names([text('Heroes/a.epub'), audio('Heroes')]), ['Heroes/a.epub + Heroes'], 'in its folder');
assert.deepEqual(names([text('H/a.epub'), text('H/b.epub'), audio('H')]), ['H/a.epub', 'H/b.epub', 'H'], 'two in the folder');
assert.deepEqual(names([text('a.epub'), audio('b.mp3')]), ['a.epub', 'b.mp3'], 'side by side with other names');
assert.deepEqual(names([text('a.epub', true), audio('a.mp3')]), ['a.epub', 'a.mp3'], 'an EPUB with its own sound');
assert.deepEqual(names([text('H/a.epub', true), text('H/b.epub'), audio('H')]), ['H/a.epub', 'H/b.epub + H'], 'next to a synced one');
assert.deepEqual(names([text('a.epub'), audio('a.mp3')], ['a.epub']), ['a.epub', 'a.mp3'], 'separated');
const [separate, half] = pairUp([text('a.epub'), audio('a.mp3')], ['a.epub']);
assert.equal(separate.pair, half.pair, 'either one puts them together again');
assert.equal(pairUp([text('a.epub'), audio('a.mp3')], [])[0].seconds, 60);

// A book of 100 pages and 1000 seconds with these chapters in each: [title, page] and [title, second].
const book = (pages, seconds) => lineUp(
  {pages: 100, chapters: pages.map(([title, page]) => [title, 0, page])},
  {seconds: 1000, chapters: seconds.map(([title, start]) => ({title, start}))});
const starts = (pages, seconds) => pages.map(([, page]) => book(pages, seconds).toAt(page));

const spoken = [['Opening', 0], ['Chapter One', 20], ['Chapter Two', 300], ['Chapter Three', 600]];
for (const written of [['1', '2', '3'], ['I', 'II', 'III'], ['1. Home', '2. Away', '3. Back'], ['Capítulo uno', 'Capítulo dos', 'Capítulo tres'],
  ['CHAPTER I: HOME', 'CHAPTER II: AWAY', 'CHAPTER III: BACK']])
  assert.deepEqual(starts(written.map((title, index) => [title, [5, 32, 61][index]]), spoken), [20, 300, 600], written[0]);
assert.deepEqual(starts([['Árbol', 0], ['El río', 50]], [['ARBOL', 0], ['el rio', 480]]), [0, 480], 'titles');
assert.deepEqual(starts([['Twenty-One', 10], ['Veintidós', 50], ['Treinta y tres', 90]],
  [['Chapter 21', 90], ['Chapter 22', 510], ['Chapter 33', 880]]), [90, 510, 880], 'numbers in words');
// Parts that start counting again.
assert.deepEqual(starts([['One', 0], ['Two', 25], ['One', 50], ['Two', 75]], [['1', 0], ['2', 260], ['1', 510], ['2', 740]]), [0, 260, 510, 740]);
// Forty tracks aren't the first chapters of a book with ten, and a sentence isn't a number.
assert.equal(book([0, 10, 20, 30, 40, 50, 60, 70, 80, 90].map((page, index) => [`${index + 1}`, page]),
  Array.from({length: 40}, (_, index) => [`${index + 1}`, index * 25])).toAt(50), 500);
assert.equal(book([['I, Claudius', 0], ['Two Towers', 52]], [['Chapter 1', 0], ['Chapter 2', 480]]).toAt(52), 520);

const {toAt, toPage} = book([['1', 10], ['2', 50]], [['1', 50], ['2', 480]]);
assert.deepEqual([toAt(5), toAt(20), toAt(99)], [0, 50, 480], 'the start of the chapter');
assert.deepEqual([toAt(20, 300), toAt(20, 480), toAt(99, 999), toAt(5, 30)], [300, 50, 999, 30], 'where you were, in the same chapter');
assert.deepEqual([toPage(0), toPage(479), toPage(999), toPage(700, 80), toPage(700, 20)], [0, 10, 50, 80, 50], 'and back');
const plain = book([], []);
assert.deepEqual([plain.toAt(50), plain.toAt(50, 505), plain.toAt(50, 530), plain.toPage(1000), plain.toPage(250)], [500, 505, 500, 99, 25]);
// A page of a short book is as near as it gets.
assert.equal(lineUp({pages: 10, chapters: []}, {seconds: 100, chapters: []}).toPage(38, 3), 3);
console.log('pair: matched and lined up');
