import {useEffect, useMemo, useRef, useState} from 'react';
import {AppRegistry, BackHandler, FileSystem, Image, Text, tw, useController, Video, View} from '@ps5-react/core';
import {Probe} from './probe.jsx';

const {book} = globalThis.__ps5ReactNative;

// The console can't list /app0, so a book to try out has a fixed name.
const FILES = ['books/test.epub', 'books/quijote.epub', 'audio/tones.m4b', 'audio/tones.mp3']
  .filter(file => FileSystem.exists(`/app0/${file}`));
const SKIP = 10;
const PAGE = tw`w-[1144px] h-[640px]`; // 1716x960 on a screen 1920 wide, where text is 52
const EM = PAGE.height * 52 / 960;

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const Hint = ({children}) => (
  <Text className="font-literata text-xl text-copper">
    {`${children}    Up, down: other file    Circle: exit    Made with MuPDF and FFmpeg`}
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

function Reader({file}) {
  const [view, setView] = useState(() => {
    try {
      const {pages, sounds} = book.open(`/app0/${file}`, PAGE.width, PAGE.height, EM);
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

function Player({file}) {
  const {time, state, sound} = useSound(`/app0/${file}`, {repeat: true});

  return (
    <>
      {sound}
      <Text className="font-literata text-4xl text-light">{file}</Text>
      <Text className="font-literata text-8xl text-light">{time}</Text>
      <Text className="font-literata text-2xl text-copper">{state}</Text>
      <Hint>{`Cross: play or pause    Left, right: ${SKIP} seconds`}</Hint>
    </>
  );
}

function App() {
  const [index, setIndex] = useState(0);
  const file = FILES[index];
  const Content = file.endsWith('.epub') ? Reader : Player;

  // Circle leaves Shelf when no screen has taken it.
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    return () => listener.remove();
  }, []);

  useController(action => {
    if (action === 'up' || action === 'down') setIndex((index + 1) % FILES.length);
  });

  return (
    <View className="w-screen h-screen items-center justify-center gap-4 bg-room">
      <Content key={file} file={file} />
    </View>
  );
}

AppRegistry.registerComponent('shelf', () => Probe);
