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

async function read(path) {
  const {title, author, seconds, sound, chapters} = await ask(shelf.read(path));
  return {
    path, author, seconds, sound, text: /\.epub$/i.test(path), title: title || path.replace(/^.*\/|\.\w+$/g, ''),
    chapters: chapters.map(([title, start]) => ({title, start})),
  };
}

const known = new Map(); // the books by file and size, since a file that's still being copied grows

// Every book of every drive, by title.
async function findBooks() {
  const files = await Promise.all(DRIVES.map(async drive => {
    const {files} = await ask(shelf.list(`${drive}/shelf`));
    return files.filter(([name]) => /\.(epub|m4b|m4a|mp3)$/i.test(name)).map(([name, size]) => [`${drive}/shelf/${name}`, size]);
  }));
  const books = await Promise.all(files.flat().map(async ([path, size]) => {
    const key = `${path} ${size}`;
    if (!known.has(key)) known.set(key, await read(path));
    return known.get(key);
  }));
  const order = new Map(books.map(book => [book, sortable(book.title)]));
  return books.sort((a, b) => order.get(a) < order.get(b) ? -1 : +(order.get(a) > order.get(b)));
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
    const id = shelf.cover(book.path, width, height, backdrop);
    waiting.set(id, setCover);
    return () => {
      waiting.delete(id);
      shelf.drop(id);
    };
  }, [book, width, height, backdrop]);
  return cover;
}
