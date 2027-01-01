import {memo, useEffect, useState} from 'react';
import {Image, motion, Text, tw, useController, View} from '@ps5-react/core';
import {lastOpened, useCover} from './library.js';

const COLUMNS = 8, ROWS = 3; // on screen
const PAGE = COLUMNS * ROWS;
const COLUMN = 150, ROW = 200; // from one cover to the next, in Tailwind's pixels
const COVER = tw`w-[120px] h-[180px]`; // 180x270 on a screen 1920 wide
const BACKDROP_WAIT = 250; // milliseconds on a book before the room changes

function length(seconds) {
  const minutes = Math.max(Math.round(seconds / 60), 1);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function Backdrop({book, fades, onShown}) {
  const cover = useCover(book, 480, 270, true);
  return cover && (
    <motion.View className="absolute inset-0" initial={fades && {opacity: 0}} animate={{opacity: 1}} onAnimationComplete={onShown}>
      <Image layer imageName={cover.image} resizeMode="stretch" className="w-screen h-screen" />
    </motion.View>
  );
}

// The selected cover lights the room. A new one fades in over the last.
function Room({book}) {
  const [books, setBooks] = useState([book]);

  useEffect(() => {
    const timer = setTimeout(() => setBooks(books => [...books.filter(other => other.path !== book.path), book]), BACKDROP_WAIT);
    return () => clearTimeout(timer);
  }, [book]);

  return books.map((book, place) => (
    <Backdrop key={book.path} book={book} fades={place > 0} onShown={() => setBooks(books => books.slice(books.indexOf(book)))} />
  ));
}

function Cover({book, selected}) {
  const cover = useCover(book, COVER.width, COVER.height);

  return (
    <View className={selected ? 'p-[4px] bg-light' : 'p-[4px]'}>
      {cover?.image ? <Image imageName={cover.image} style={{width: cover.width, height: cover.height}} />
        : <View className={cover ? 'items-center justify-center p-2 bg-copper' : 'bg-light/[.08]'} style={COVER}>
            {cover && <Text className="font-literata text-[19px] text-ink text-center line-clamp-5">{book.title}</Text>}
          </View>}
    </View>
  );
}

// `place` counts from the first row on screen, and `selected` is a column, or -1 when it's in another row.
const Row = memo(({books, row, place, selected}) => (
  <motion.View initial={false} animate={{y: place * ROW}} className="absolute inset-x-0 top-0 h-[188px] flex-row items-end gap-[22px]">
    {books.slice(row * COLUMNS, (row + 1) * COLUMNS).map((book, column) => (
      <View key={book.path} className="w-[128px] items-center">
        <Cover book={book} selected={column === selected} />
      </View>
    ))}
  </motion.View>
));

const Mark = ({children}) => (
  <View className="px-3 rounded-full border border-copper">
    <Text className="font-atkinson text-[19px] text-light">{children}</Text>
  </View>
);

const clamp = (value, least, most) => Math.max(least, Math.min(value, most));

export function Shelf({books, onOpen}) {
  const rows = Math.ceil(books.length / COLUMNS);
  // Selects a book and keeps its row on screen, with `top` the first row there.
  const place = (index, top) => {
    const selected = clamp(index, 0, books.length - 1), row = Math.floor(selected / COLUMNS);
    return {books, selected, top: clamp(clamp(top, 0, Math.max(rows - ROWS, 0)), row - ROWS + 1, row)};
  };
  const [{selected, top, books: before}, setPlace] = useState(() => {
    const last = lastOpened(), index = books.findIndex(book => book.path === last);
    return place(index, Math.floor(index / COLUMNS) - 1);
  });
  const book = books[selected];

  useController(action => {
    if (action === 'left') setPlace(place(selected - 1, top));
    if (action === 'right') setPlace(place(selected + 1, top));
    if (action === 'up' && selected >= COLUMNS) setPlace(place(selected - COLUMNS, top));
    if (action === 'down' && Math.floor(selected / COLUMNS) < rows - 1) setPlace(place(selected + COLUMNS, top));
    if (action === 'l1') setPlace(place(selected - PAGE, top - ROWS));
    if (action === 'r1') setPlace(place(selected + PAGE, top + ROWS));
    if (action === 'confirm') onOpen(book);
  });

  // Books came or went: stay on the same one, or on the one that took its place.
  if (before !== books) {
    const index = books.findIndex(({path}) => path === before[selected].path);
    setPlace(place(index < 0 ? selected : index, top));
    return null;
  }

  // A row above and one below are there already, for when they slide in.
  const first = Math.max(top - 1, 0), shown = Math.min(top + ROWS + 1, rows) - first;

  return (
    <>
      <Room book={book} />
      <View className="absolute inset-x-[51px] top-[12px] h-[100px] justify-end gap-1">
        <Text className={`font-literata text-light line-clamp-2 ${book.title.length <= 40 ? 'text-[42px]' : 'text-2xl'}`}>{book.title}</Text>
        <View className="flex-row items-center gap-3">
          {!!book.author && <Text className="font-atkinson text-[19px] text-light/[.72]">{book.author}</Text>}
          {book.seconds > 0 && <Text className="font-atkinson text-[19px] text-light/[.72]">{length(book.seconds)}</Text>}
          {book.text && <Mark>Text</Mark>}
          {book.sound && <Mark>Audio</Mark>}
        </View>
      </View>
      <View className="absolute inset-x-[51px] top-[120px] bottom-0 overflow-hidden">
        {Array.from({length: shown}, (_, index) => first + index).map(row => (
          <Row key={row} books={books} row={row} place={row - top} selected={row === Math.floor(selected / COLUMNS) ? selected % COLUMNS : -1} />
        ))}
      </View>
    </>
  );
}

export const EmptyShelf = () => (
  <>
    <Text className="font-literata text-[42px] text-light">Your shelf is empty</Text>
    <Text className="font-atkinson text-2xl text-light/[.72]">
      Put your books in /data/shelf, or in a folder called shelf on a USB or M.2 drive.
    </Text>
  </>
);
