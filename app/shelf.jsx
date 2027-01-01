import {useEffect, useState} from 'react';
import {Image, motion, Text, tw, useController, View} from '@ps5-react/core';
import {lastOpened, useCover} from './library.js';

const SELECTED = tw`w-[276px] h-[413px]`; // 414x620 on a screen 1920 wide
const OTHER = tw`w-[169px] h-[253px]`; // 254x380
const STEP = 193; // from one cover to the next, in Tailwind's pixels
const ASIDE = 54; // what the selected one pushes the others
const AROUND = 4; // covers on each side, one more than fits
const BACKDROP_WAIT = 250; // milliseconds on a book before the room changes

function length(seconds) {
  const minutes = Math.max(Math.round(seconds / 60), 1);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

function Backdrop({path, fades, onShown}) {
  const cover = useCover(path, 480, 270, true);
  return cover && (
    <motion.View className="absolute inset-0" initial={fades && {opacity: 0}} animate={{opacity: 1}} onAnimationComplete={onShown}>
      <Image layer imageName={cover.image} resizeMode="stretch" className="w-screen h-screen" />
    </motion.View>
  );
}

// The selected cover lights the room. A new one fades in over the last.
function Room({path}) {
  const [paths, setPaths] = useState([path]);

  useEffect(() => {
    const timer = setTimeout(() => setPaths(paths => [...paths.filter(other => other !== path), path]), BACKDROP_WAIT);
    return () => clearTimeout(timer);
  }, [path]);

  return paths.map((path, place) => (
    <Backdrop key={path} path={path} fades={place > 0} onShown={() => setPaths(paths => paths.slice(paths.indexOf(path)))} />
  ));
}

// `place` counts from the selected cover, in the middle.
function Cover({book, place}) {
  const cover = useCover(book.path, SELECTED.width, SELECTED.height);
  const box = place ? OTHER : SELECTED;
  const scale = box.width / SELECTED.width;

  return (
    <motion.View initial={false} animate={{x: place * STEP + Math.sign(place) * ASIDE}}
      className="absolute inset-x-0 bottom-[70px] items-center">
      {cover && (cover.image
        ? <Image layer imageName={cover.image} resizeMode="stretch"
            style={{width: cover.width * scale, height: cover.height * scale}} />
        : <View className="items-center justify-center p-4 bg-copper" style={box}>
            <Text className="font-literata text-xl text-ink text-center line-clamp-6">{book.title}</Text>
          </View>)}
    </motion.View>
  );
}

const Mark = ({children}) => (
  <View className="px-4 py-1 rounded-full border border-copper">
    <Text className="font-atkinson text-[19px] text-light">{children}</Text>
  </View>
);

export function Shelf({books, onOpen}) {
  const [selected, setSelected] = useState(() => {
    const last = lastOpened();
    return Math.max(books.findIndex(book => book.path === last), 0);
  });
  const book = books[selected];
  const letters = book.title.length;
  const first = Math.max(selected - AROUND, 0);

  useController(action => {
    if (action === 'left') setSelected(Math.max(selected - 1, 0));
    if (action === 'right') setSelected(Math.min(selected + 1, books.length - 1));
    if (action === 'confirm') onOpen(book);
  });

  return (
    <>
      <Room path={book.path} />
      <View className="absolute inset-x-[60px] top-[24px] items-center gap-1">
        <Text className={`font-literata text-light text-center ${letters <= 24 ? 'text-[67px]' : letters <= 75 ? 'text-[42px]' : 'text-2xl'}`}>
          {book.title}
        </Text>
        {!!book.author && <Text className="font-atkinson text-2xl text-light/[.72]">{book.author}</Text>}
        <View className="flex-row items-center gap-3">
          {book.seconds > 0 && <Text className="font-atkinson text-[19px] text-light/[.72]">{length(book.seconds)}</Text>}
          {book.text && <Mark>Text</Mark>}
          {book.sound && <Mark>Audio</Mark>}
        </View>
      </View>
      {books.slice(first, selected + AROUND + 1).map((book, index) => (
        <Cover key={book.path} book={book} place={first + index - selected} />
      ))}
      <View className="absolute inset-x-0 bottom-[67px] h-[3px] bg-copper" />
    </>
  );
}

export const EmptyShelf = () => (
  <>
    <Text className="font-literata text-[42px] text-light">Your shelf is empty</Text>
    <Text className="font-atkinson text-2xl text-light/[.72]">
      Put your books in /data/shelf, or in a folder called shelf on a USB or M.2 drive.
    </Text>
    <Text className="font-atkinson text-2xl text-light/[.72]">Then close Shelf with Circle and open it again.</Text>
  </>
);
