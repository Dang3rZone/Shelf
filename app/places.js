// Where you are in each book, and the last one you opened.
import {useEffect, useRef} from 'react';
import {FileSystem} from '@ps5-react/core';

const FILE = '/download0/places.json';
const KEEP_EVERY = 5000; // milliseconds
const NEARLY = 10; // seconds from the end that count as finished

function load() {
  try {
    return JSON.parse(FileSystem.readFile(FILE));
  } catch {
    return {books: {}}; // the first start
  }
}

const places = load();

// Without the drive, so a book keeps its place on another USB port or another drive.
const keyOf = book => book.path.replace(/^.*?\/shelf\//, '');

// Whole or not at all: a console without power never leaves half a file.
function save() {
  FileSystem.writeFile(`${FILE}.new`, JSON.stringify(places), {sync: true});
  FileSystem.rename(`${FILE}.new`, FILE);
}

export const lastOpened = () => places.last;

export function rememberOpened(book) {
  places.last = book.path;
  save();
}

/** The place as {progress, ...}, from 0 to 1 and what its screen kept with it. */
export const placeOf = book => places.books[keyOf(book)] ?? {progress: 0};

/** The place to open a book at: a finished one starts again, at the speed it had. */
export const openingPlace = book => placeOf(book).progress < 1 ? placeOf(book) : {progress: 0, speed: placeOf(book).speed};

export const soundProgress = (position, duration) => !duration ? 0 : duration - position < NEARLY ? 1 : position / duration;

/** Keeps the place of a book while it's open, every few seconds and when it closes. */
export function usePlace(book, place) {
  const now = useRef(null);
  now.current = place;

  useEffect(() => {
    const keep = () => {
      if (JSON.stringify(placeOf(book)) === JSON.stringify(now.current)) return;
      places.books[keyOf(book)] = now.current;
      save();
    };
    const timer = setInterval(keep, KEEP_EVERY);
    return () => {
      clearInterval(timer);
      keep();
    };
  }, [book]);
}
