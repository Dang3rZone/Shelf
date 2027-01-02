// Where you are in each book, its bookmarks, and the last one you opened.
import {useEffect, useLayoutEffect} from 'react';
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

/** How much of a book is done, in the mode it was left in. An audiobook apart from its ebook has a place of its own. */
export const progressOf = book => placeOf(placeOf(book).mode === 'Listen' && book.audio || book).progress;

/** Changes a part of a book's place. */
export function keepPlace(book, change) {
  places.books[keyOf(book)] = {...placeOf(book), ...change};
}

/** Shelf 0.3 kept a place in the sound of an EPUB by the number of its file, and a bookmark there had no page. */
export function joinParts(book, {parts, placeAt}) {
  const join = ({number, ...place}) => {
    if (number === undefined) return place;
    const at = place.at + (parts[number]?.start ?? 0);
    return {...place, at, ...placeAt(at)};
  };
  places.books[keyOf(book)] = join(placeOf(book));
  places.marks[keyOf(book)] = marksOf(book).map(join);
}

/** The place to open a book at: a finished one starts again, at the speed it had. */
export const openingPlace = book => placeOf(book).progress < 1 ? placeOf(book) : {progress: 0, speed: placeOf(book).speed};

export const soundProgress = (position, duration) => !duration ? 0 : duration - position < NEARLY ? 1 : position / duration;

/** Keeps the place of a book while it's open, every few seconds and when it closes. */
export function usePlace(book, place) {
  useLayoutEffect(() => keepPlace(book, place)); // or a change of mode could come before it

  useEffect(() => {
    let kept = null;
    const save = () => {
      const now = JSON.stringify(placeOf(book));
      if (now !== kept) keep();
      kept = now;
    };
    const timer = setInterval(save, KEEP_EVERY);
    return () => {
      clearInterval(timer);
      save();
    };
  }, [book]);
}
