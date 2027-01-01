import {useEffect, useMemo, useRef, useState} from 'react';
import {AppRegistry, BackHandler, Image, Text, tw, useController, Video, View} from '@ps5-react/core';
import {findBooks, rememberOpened} from './library.js';
import {EmptyShelf, Shelf} from './shelf.jsx';

const {book} = globalThis.__ps5ReactNative;

const SKIP = 10;
const PAGE = tw`w-[1144px] h-[640px]`; // 1716x960 on a screen 1920 wide, where text is 52
const EM = PAGE.height * 52 / 960;

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const Hint = ({children}) => (
  <Text className="font-literata text-xl text-copper">
    {`${children}    Circle: back to the shelf    Made with MuPDF and FFmpeg`}
  </Text>
);

// Plays a file while `sound` is on screen. Cross pauses, left and right skip.
function useSound(source, props) {
  const audio = useRef(null);
  const [paused, setPaused] = useState(false);
  const [{position, duration}, setTime] = useState({position: 0, duration: 0});
  const [error, setError] = useState('');

  const skip = seconds => {
    const status = audio.current?.getStatus();
    if (!status) return;
    const target = Math.min(Math.max(status.position + seconds, 0), status.duration);
    audio.current.seek(target);
    setTime({position: target, duration: status.duration});
  };

  useController(action => {
    if (action === 'confirm') setPaused(!paused);
    if (action === 'left') skip(-SKIP);
    if (action === 'right') skip(SKIP);
  });

  return {
    position, time: `${clock(position)} / ${clock(duration)}`, state: error || (paused ? 'Paused' : 'Playing'),
    sound: <Video ref={audio} source={source} paused={paused} className="w-px h-px" progressUpdateInterval={100}
      onProgress={({currentTime, seekableDuration}) => setTime({position: currentTime, duration: seekableDuration})}
      onError={event => setError(event.error)} {...props} />,
  };
}

function Pages({pages}) {
  const [{page, image}, setView] = useState(() => ({page: 0, image: book.draw(0, -1)}));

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
function Together({source, number, onEnd}) {
  const {position, time, state, sound} = useSound(source, {onEnd});
  const [sentence, page] = book.follow(number, position);
  const image = useMemo(() => book.draw(page, sentence), [page, sentence]);

  return (
    <>
      {sound}
      <Image imageName={image} style={PAGE} />
      <Hint>{`${state} ${time}    Cross: pause    Left, right: ${SKIP} seconds`}</Hint>
    </>
  );
}

function Reader({path}) {
  const [view, setView] = useState(() => {
    try {
      const {pages, sounds} = book.open(path, PAGE.width, PAGE.height, EM);
      return {pages, sounds, number: 0, source: sounds && book.sound(0)};
    } catch (failure) {
      return {error: failure.message};
    }
  });
  const {pages, sounds, number, source, error} = view;

  const playNext = () => {
    if (number + 1 < sounds) setView({...view, number: number + 1, source: book.sound(number + 1)});
  };

  if (error) return <Text className="font-literata text-2xl text-light">{error}</Text>;
  return source ? <Together key={number} source={source} number={number} onEnd={playNext} /> : <Pages pages={pages} />;
}

function Player({path, title}) {
  const {time, state, sound} = useSound(path, {repeat: true});

  return (
    <>
      {sound}
      <Text className="font-literata text-4xl text-light text-center">{title}</Text>
      <Text className="font-literata text-[67px] text-light">{time}</Text>
      <Text className="font-literata text-2xl text-copper">{state}</Text>
      <Hint>{`Cross: play or pause    Left, right: ${SKIP} seconds`}</Hint>
    </>
  );
}

function App() {
  const [books, setBooks] = useState(null);
  const [opened, setOpened] = useState(null);

  useEffect(() => { findBooks().then(setBooks); }, []);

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
  if (opened) screen = opened.text ? <Reader {...opened} /> : <Player {...opened} />;
  else if (books) screen = books.length ? <Shelf books={books} onOpen={open} /> : <EmptyShelf />;

  return <View className="w-screen h-screen items-center justify-center gap-4 bg-room">{screen}</View>;
}

AppRegistry.registerComponent('shelf', () => App);
