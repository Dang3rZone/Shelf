import {useEffect, useState} from 'react';
import {Image, motion} from '@ps5-react/core';
import {useCover} from './library.js';

const WAIT = 250; // milliseconds on a book before the room changes

function Backdrop({book, fades, onShown}) {
  const cover = useCover(book, 480, 270, true);
  return cover && (
    <motion.View className="absolute inset-0" initial={fades && {opacity: 0}} animate={{opacity: 1}} onAnimationComplete={onShown}>
      <Image layer imageName={cover.image} resizeMode="stretch" className="w-screen h-screen" />
    </motion.View>
  );
}

// The selected cover lights the room. A new one fades in over the last.
export function Room({book}) {
  const [books, setBooks] = useState([book]);

  useEffect(() => {
    const timer = setTimeout(() => setBooks(books => [...books.filter(other => other.path !== book.path), book]), WAIT);
    return () => clearTimeout(timer);
  }, [book]);

  return books.map((book, place) => (
    <Backdrop key={book.path} book={book} fades={place > 0} onShown={() => setBooks(books => books.slice(books.indexOf(book)))} />
  ));
}
