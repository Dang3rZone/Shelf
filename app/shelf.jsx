import {memo, useEffect, useMemo, useRef, useState} from 'react';
import {Image, motion, Text, tw, useController, View} from '@ps5-react/core';
import {About} from './about.jsx';
import {useCover} from './library.js';
import {lastOpened, progressOf} from './places.js';
import {spoken} from './time.js';
import {Update, useUpdate} from './update.jsx';

const COLUMNS = 8, ROWS = 3; // on screen
const PAGE = COLUMNS * ROWS;
const ROW = 200; // from one row to the next, in Tailwind's pixels
const COVER = tw`w-[120px] h-[180px]`; // 180x270 on a screen 1920 wide

function Cover({book, selected}) {
  const cover = useCover(book, COVER.width, COVER.height);
  const progress = progressOf(book);

  return (
    <View className={selected ? 'p-[4px] bg-light' : 'p-[4px]'}>
      {cover?.image ? <Image imageName={cover.image} style={{width: cover.width, height: cover.height}} />
        : <View className={cover ? 'items-center justify-center p-2 bg-copper' : 'bg-light/[.08]'} style={COVER}>
            {cover && <Text className="font-literata text-[19px] text-ink text-center line-clamp-5">{book.title}</Text>}
          </View>}
      {progress > 0 && (
        <View className="absolute inset-x-[4px] bottom-[4px] h-[4px] bg-room">
          <View className="h-full bg-copper" style={{width: `${progress * 100}%`}} />
        </View>
      )}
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

// How much is left, or how long the whole book is.
function size({seconds}, progress) {
  if (progress === 1) return 'Finished';
  if (seconds) return progress ? `${spoken(seconds * (1 - progress))} left` : spoken(seconds);
  return progress ? `${Math.round(progress * 100)}%` : '';
}

const Dim = ({children}) => <Text className="font-atkinson text-[19px] text-light/[.72]">{children}</Text>;

const Mark = ({children}) => (
  <View className="px-3 rounded-full border border-copper">
    <Text className="font-atkinson text-[19px] text-light">{children}</Text>
  </View>
);

const clamp = (value, least, most) => Math.max(least, Math.min(value, most));

// The grid of one kind of books, from the book with the path `start`. It doesn't move while it's `idle`.
function Grid({books, start, idle, onSelect, onOpen, onPair}) {
  const rows = Math.ceil(books.length / COLUMNS);
  // Selects a book and keeps its row on screen, with `top` the first row there.
  const place = (index, top) => {
    const selected = clamp(index, 0, books.length - 1), row = Math.floor(selected / COLUMNS);
    return {books, selected, top: clamp(clamp(top, 0, Math.max(rows - ROWS, 0)), row - ROWS + 1, row)};
  };
  const [{selected, top, books: before}, setPlace] = useState(() => {
    const index = books.findIndex(book => book.path === start);
    return place(index, Math.floor(index / COLUMNS) - 1);
  });
  const book = books[selected], left = size(book, progressOf(book));

  useEffect(() => onSelect(book), [book]);

  useController(action => {
    if (idle) return;
    if (action === 'left') setPlace(place(selected - 1, top));
    if (action === 'right') setPlace(place(selected + 1, top));
    if (action === 'up' && selected >= COLUMNS) setPlace(place(selected - COLUMNS, top));
    if (action === 'down' && Math.floor(selected / COLUMNS) < rows - 1) setPlace(place(selected + COLUMNS, top));
    if (action === 'l1') setPlace(place(selected - PAGE, top - ROWS));
    if (action === 'r1') setPlace(place(selected + PAGE, top + ROWS));
    if (action === 'confirm') onOpen(book);
    if (action === 'square' && book.pair) onPair(book);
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
      <View className="absolute left-[51px] right-[440px] top-[12px] h-[100px] justify-end gap-1">
        <Text className={`font-literata text-light line-clamp-2 ${book.title.length <= 32 ? 'text-[42px]' : 'text-2xl'}`}>{book.title}</Text>
        <View className="flex-row items-center gap-3">
          {!!book.author && <Dim>{book.author}</Dim>}
          {!!left && <Dim>{left}</Dim>}
          {book.text && (book.sound || book.audio) && <Mark>Audio</Mark>}
          {!!book.pair && <Dim>{book.audio ? 'Square: separate them' : 'Square: put them together'}</Dim>}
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

const KINDS = [
  {name: 'Books', holds: book => book.text, files: 'An .epub file, with or without its sound,'},
  {name: 'Audiobooks', holds: book => !book.text, files: 'An .m4b, .m4a or .mp3 file, or a folder of them,'},
];

/** Every book, with the ones to read and the ones to listen to apart. L2 and R2 change between them. */
export function Shelf({books, onSelect, onOpen, onPair}) {
  const kinds = useMemo(() => KINDS.map(({holds}) => books.filter(holds)), [books]);
  const [kind, setKind] = useState(() => {
    const last = lastOpened(), opened = kinds.findIndex(books => books.some(({path}) => path === last));
    return Math.max(opened < 0 ? kinds.findIndex(books => books.length) : opened, 0);
  });
  const [panel, setPanel] = useState(null);
  const update = useUpdate();
  const starts = useRef([]); // the book each grid was on

  useController(action => {
    if (panel) return;
    if (action === 'options') setPanel('about');
    if (action === 'triangle' && update) setPanel('update');
    if (action === 'l2') setKind(0);
    if (action === 'r2') setKind(1);
  });

  const select = book => {
    starts.current[kind] = book.path;
    onSelect(book);
  };

  return (
    <>
      {kinds[kind].length ? (
        <Grid key={kind} books={kinds[kind]} start={starts.current[kind] ?? lastOpened()} idle={!!panel}
          onSelect={select} onOpen={onOpen} onPair={onPair} />
      ) : (
        <>
          <Text className="font-literata text-[42px] text-light">Nothing here yet</Text>
          <Dim>{`${KINDS[kind].files} goes in the folder called shelf of any drive.`}</Dim>
        </>
      )}
      <View className="absolute right-[51px] top-[18px] items-end gap-4">
        <View className="flex-row items-center gap-3">
          <Dim>L2</Dim>
          {KINDS.map(({name}, index) => (
            <View key={name} className={`px-5 py-2 rounded-full ${index === kind ? 'bg-copper' : 'bg-light/[.28]'}`}>
              <Text className={`font-atkinson text-[22px] ${index === kind ? 'text-ink' : 'text-light'}`}>{name}</Text>
            </View>
          ))}
          <Dim>R2</Dim>
        </View>
        {update ? <Text className="font-atkinson text-[19px] text-copper">{`Triangle: Shelf ${update.version} is out`}</Text>
          : <Dim>Options: about Shelf</Dim>}
      </View>
      {panel === 'about' && <About onClose={() => setPanel(null)} />}
      {panel === 'update' && <Update update={update} onClose={() => setPanel(null)} />}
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
