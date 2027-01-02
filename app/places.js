// Where you are in each book, its bookmarks, and the last one you opened.
import {useEffect, useRef} from 'react';
import {load, save} from './state.js';

const KEEP_EVERY = 5000; // milliseconds
const NEARLY = 10; // seconds from the end that count as finished

const places = {marks: {}, ...load('places', {books: {}})};
const keep = () => save('places', places);

// Without the drive, so a book keeps its place on another USB port or another drive.
const keyOf = book => book.path.replace(/^.*?\/shelf\//, '');

export const lastOpened = () => places.last;

export function rememberOpened(book) {
  places.last = book.path;
  keep();
}

export const marksOf = book => places.marks[keyOf(book)] ?? [];

export function setMarks(book, marks) {
  places.marks[keyOf(book)] = marks;
  keep();
}

/** The place as {progress, ...}, from 0 to 1 and what its screen kept with it. */
export const placeOf = book => places.books[keyOf(book)] ?? {progress: 0};

/** Shelf 0.3 kept a place in the sound of an EPUB by the number of its file. Now `parts` count as one. */
export function joinParts(book, parts) {
  const join = ({number, ...place}) => number === undefined ? place : {...place, at: place.at + (parts[number]?.start ?? 0)};
  places.books[keyOf(book)] = join(placeOf(book));
  places.marks[keyOf(book)] = marksOf(book).map(join);
}

/** The place to open a book at: a finished one starts again, at the speed it had. */
export const openingPlace = book => placeOf(book).progress < 1 ? placeOf(book) : {progress: 0, speed: placeOf(book).speed};

export const soundProgress = (position, duration) => !duration ? 0 : duration - position < NEARLY ? 1 : position / duration;

/** Keeps the place of a book while it's open, every few seconds and when it closes. */
export function usePlace(book, place) {
  const now = useRef(null);
  now.current = place;

  useEffect(() => {
    const keepPlace = () => {
      if (JSON.stringify(placeOf(book)) === JSON.stringify(now.current)) return;
      places.books[keyOf(book)] = now.current;
      keep();
    };
    const timer = setInterval(keepPlace, KEEP_EVERY);
    return () => {
      clearInterval(timer);
      keepPlace();
    };
  }, [book]);
}
