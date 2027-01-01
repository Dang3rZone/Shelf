// Finds the books and asks native/shelf_api.cpp about them.
import {useEffect, useState} from 'react';
import {FileSystem} from '@ps5-react/core';

const {shelf} = globalThis.__ps5ReactNative;

const DRIVES = ['/data', '/mnt/ext0', '/mnt/ext1', ...Array.from({length: 8}, (_, number) => `/mnt/usb${number}`)];
const LAST = '/download0/last-book';

const waiting = new Map(); // what to call with the answer to each question
setInterval(() => {
  for (const answer of shelf.poll()) {
    waiting.get(answer.id)(answer);
    waiting.delete(answer.id);
  }
}, 16);

const read = path => new Promise(resolve => waiting.set(shelf.read(path), resolve));

// Without accents and capitals, so Árbol comes before barco.
const sortable = title => title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

/** Every book of every drive, by title. */
export async function findBooks() {
  const paths = DRIVES.map(drive => `${drive}/shelf`).filter(FileSystem.exists).flatMap(folder =>
    FileSystem.readDir(folder).map(({name}) => `${folder}/${name}`)
      .filter(path => /\/[^./][^/]*\.(epub|m4b|m4a|mp3)$/i.test(path)));
  const books = await Promise.all(paths.map(async path => {
    const {title, author, seconds, sound} = await read(path);
    return {path, author, seconds, sound, text: /\.epub$/i.test(path),
      title: title || path.replace(/^.*\/|\.\w+$/g, '')};
  }));
  const order = new Map(books.map(book => [book, sortable(book.title)]));
  return books.sort((a, b) => order.get(a) < order.get(b) ? -1 : +(order.get(a) > order.get(b)));
}

export const lastOpened = () => FileSystem.exists(LAST) ? FileSystem.readFile(LAST) : '';
export const rememberOpened = book => FileSystem.writeFile(LAST, book.path);

/** The cover as {image, width, height}, as big as it fits, or null until it's drawn. image is '' without a cover. */
export function useCover(path, width, height, backdrop = false) {
  const [cover, setCover] = useState(null);
  useEffect(() => {
    const id = shelf.cover(path, width, height, backdrop);
    waiting.set(id, setCover);
    return () => {
      waiting.delete(id);
      shelf.drop(id);
    };
  }, [path, width, height, backdrop]);
  return cover;
}
