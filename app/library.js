// Finds the books and asks native/shelf_api.cpp about them.
import {useEffect, useState} from 'react';
import {FileSystem} from '@ps5-react/core';

const {shelf} = globalThis.__ps5ReactNative;

const DRIVES = ['/data', '/mnt/ext0', '/mnt/ext1', ...Array.from({length: 8}, (_, number) => `/mnt/usb${number}`)];
const LAST = '/download0/last-book';
const LOOK_EVERY = 3000; // milliseconds

const waiting = new Map(); // what to call with the answer to each question
setInterval(() => {
  for (const answer of shelf.poll()) {
    waiting.get(answer.id)(answer);
    waiting.delete(answer.id);
  }
}, 16);

const ask = id => new Promise(resolve => waiting.set(id, resolve));

// Without accents and capitals, so Árbol comes before barco.
const sortable = title => title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const AUDIO = /\.(m4b|m4a|mp3)$/i, EPUB = /\.epub$/i, PICTURE = /\.(jpe?g|png)$/i;
const nameOf = path => path.replace(/^.*\/|\.\w+$/g, '');

// 2 before 10.
const numbered = name => name.replace(/\d+/g, digits => digits.padStart(12, '0'));
const by = key => (a, b) => key(a) < key(b) ? -1 : +(key(a) > key(b));

async function readEpub(path) {
  const {title, author, seconds, sound} = await ask(shelf.read(path));
  return {path, picture: path, title: title || nameOf(path), author, seconds, sound, text: true};
}

// A book of one audio file, or of all the files of a folder one after another.
async function readAudio(path, files, picture) {
  const parts = [];
  const chapters = [];
  const read = await Promise.all(files.map(file => ask(shelf.read(file))));
  const named = new Set(read.map(({title}) => title)).size === files.length; // or every file has the book's title
  let seconds = 0;
  read.forEach((part, index) => {
    parts.push({path: files[index], start: seconds});
    if (part.chapters.length > 1) chapters.push(...part.chapters.map(([title, start]) => ({title, start: seconds + start})));
    else if (files.length > 1) chapters.push({title: named && part.title || nameOf(files[index]), start: seconds});
    seconds += part.seconds;
  });
  const [{title, album, author}] = read;
  return {
    path, picture: picture ?? files[0], title: (files.length > 1 ? album : title) || (path === files[0] ? nameOf(path) : path.replace(/^.*\//, '')),
    author, seconds, sound: true, text: false, parts, chapters,
  };
}

const known = new Map(); // the books by their files and sizes, since a file that's still being copied grows

// Every book of every drive, by title.
async function findBooks() {
  const found = []; // [key, how to read it]
  const shelves = DRIVES.map(drive => `${drive}/shelf`);
  const lists = await Promise.all(shelves.map(folder => ask(shelf.list(folder))));
  lists.forEach(({files}, drive) => {
    const folders = new Map();
    for (const [name, size] of files) {
      const path = `${shelves[drive]}/${name}`, folder = name.includes('/') ? path.replace(/\/[^/]*$/, '') : path;
      if (EPUB.test(name)) found.push([`${path} ${size}`, () => readEpub(path)]);
      else if (AUDIO.test(name) || folder !== path) folders.set(folder, [...folders.get(folder) ?? [], [path, size]]);
    }
    for (const [folder, files] of folders) {
      files.sort(by(([path]) => numbered(path)));
      const sounds = files.map(([path]) => path).filter(path => AUDIO.test(path));
      const pictures = files.map(([path]) => path).filter(path => PICTURE.test(path));
      const picture = pictures.find(path => /cover|folder|front/i.test(path)) ?? pictures[0];
      if (sounds.length) found.push([files.flat().join(' '), () => readAudio(folder, sounds, picture)]);
    }
  });
  const books = await Promise.all(found.map(async ([key, read]) => {
    if (!known.has(key)) known.set(key, await read());
    return known.get(key);
  }));
  const order = new Map(books.map(book => [book, sortable(book.title)]));
  return books.sort(by(book => order.get(book)));
}

const same = (before, after) => before?.length === after.length && after.every((book, index) => book === before[index]);

/** The books, or null until they're found. Looks for new and deleted ones while it's `looking`. */
export function useBooks(looking) {
  const [books, setBooks] = useState(null);
  useEffect(() => {
    let timer;
    const look = async () => {
      const found = await findBooks();
      setBooks(books => same(books, found) ? books : found);
      if (timer !== null) timer = setTimeout(look, LOOK_EVERY);
    };
    if (looking) look();
    return () => {
      clearTimeout(timer);
      timer = null;
    };
  }, [looking]);
  return books;
}

export const lastOpened = () => FileSystem.exists(LAST) ? FileSystem.readFile(LAST) : '';
export const rememberOpened = book => FileSystem.writeFile(LAST, book.path);

/** The cover as {image, width, height}, as big as it fits, or null until it's drawn. image is '' without a cover. */
export function useCover(book, width, height, backdrop = false) {
  const [cover, setCover] = useState(null);
  useEffect(() => {
    const id = shelf.cover(book.picture, width, height, backdrop);
    waiting.set(id, setCover);
    return () => {
      waiting.delete(id);
      shelf.drop(id);
    };
  }, [book, width, height, backdrop]);
  return cover;
}
