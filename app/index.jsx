import {useEffect, useMemo, useState} from 'react';
import {AppRegistry, BackHandler, Image, Text, tw, useController, View} from '@ps5-react/core';
import {useBooks} from './library.js';
import {openingPlace, rememberOpened, soundProgress, usePlace} from './places.js';
import {Choices, speedList} from './panel.jsx';
import {Probe} from './probe.jsx';
import {Player} from './player.jsx';
import {Room} from './room.jsx';
import {EmptyShelf, Shelf} from './shelf.jsx';
import {useSound} from './sound.jsx';
import {clock} from './time.js';

const {book} = globalThis.__ps5ReactNative;

const SKIP = 10;
const PAGE = tw`w-[1144px] h-[640px]`; // 1716x960 on a screen 1920 wide, where text is 52
const EM = PAGE.height * 52 / 960;

const Hint = ({children}) => (
  <Text className="font-literata text-xl text-copper">
    {`${children}    Circle: back to the shelf`}
  </Text>
);

// Text has no seconds, and its pages change with their size, so its place is how far it is.
function Pages({file, pages, progress}) {
  const last = Math.max(pages - 1, 1);
  const [{page, image}, setView] = useState(() => {
    const page = Math.round(progress * last);
    return {page, image: book.draw(page, -1)};
  });
  usePlace(file, {progress: page / last});

  useController(action => {
    const next = page + (action === 'right' || action === 'r1') - (action === 'left' || action === 'l1');
    if (next !== page && next >= 0 && next < pages) setView({page: next, image: book.draw(next, -1)});
  });

  return (
    <>
      <Image imageName={image} style={PAGE} />
      <Hint>{`Page ${page + 1} of ${pages}    Left, right: turn the page`}</Hint>
    </>
  );
}

// The page follows the voice.
function Together({file, pages, source, number, last, at, speed, setSpeed, onEnd}) {
  const {position, duration, paused, error, seek, setPaused, sound} = useSound([{path: source, start: 0}], {
    at, onEnd, rate: speed, progressUpdateInterval: 100,
  });
  const [sentence, page] = book.follow(number, position);
  usePlace(file, {progress: last && soundProgress(position, duration) === 1 ? 1 : page / pages, number, at: position, speed});
  const [choosing, setChoosing] = useState(false);
  const image = useMemo(() => book.draw(page, sentence), [page, sentence]);

  useController(action => {
    if (choosing) return;
    if (action === 'confirm') setPaused(!paused);
    if (action === 'square') setChoosing(true);
    if (action === 'left') seek(position - SKIP);
    if (action === 'right') seek(position + SKIP);
  });

  return (
    <>
      {sound}
      <Image imageName={image} style={PAGE} />
      <Hint>{`${error || (paused ? 'Paused' : 'Playing')} ${clock(position)} / ${clock(duration)}    Cross: pause    Left, right: ${SKIP} seconds    Square: speed`}</Hint>
      {choosing && <Choices list={speedList(speed, setSpeed)} onClose={() => setChoosing(false)} />}
    </>
  );
}

function Reader({file}) {
  const [view, setView] = useState(() => {
    try {
      const {pages, sounds} = book.open(file.path, PAGE.width, PAGE.height, EM);
      const {progress, number = 0, at} = openingPlace(file);
      return {pages, sounds, progress, number, at, source: sounds && book.sound(number)};
    } catch (failure) {
      return {error: failure.message};
    }
  });
  const {pages, sounds, progress, number, at, source, error} = view;
  const [speed, setSpeed] = useState(openingPlace(file).speed ?? 1);

  const playNext = () => {
    if (number + 1 < sounds) setView({...view, number: number + 1, at: 0, source: book.sound(number + 1)});
  };

  if (error) return <Text className="font-literata text-2xl text-light">{error}</Text>;
  return source ? (
    <Together key={number} file={file} pages={pages} source={source} number={number} last={number === sounds - 1} at={at}
      speed={speed} setSpeed={setSpeed} onEnd={playNext} />
  ) : <Pages file={file} pages={pages} progress={progress} />;
}

function App() {
  const [opened, setOpened] = useState(null);
  const [selected, setSelected] = useState(null);
  const books = useBooks(!opened);

  // Circle goes back to the shelf, and from there it leaves.
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (opened) setOpened(null);
      else BackHandler.exitApp();
      return true;
    });
    return () => listener.remove();
  }, [opened]);

  const open = book => {
    rememberOpened(book);
    setOpened(book);
  };

  let screen = <Text className="font-atkinson text-2xl text-light">Looking for your books</Text>;
  if (opened) screen = opened.text ? <Reader file={opened} /> : <Player book={opened} />;
  else if (books) screen = books.length ? <Shelf books={books} onSelect={setSelected} onOpen={open} /> : <EmptyShelf />;

  return (
    <View className="w-screen h-screen items-center justify-center gap-4 bg-room">
      {selected && <Room book={selected} />}
      {screen}
    </View>
  );
}

AppRegistry.registerComponent('shelf', () => Probe);
