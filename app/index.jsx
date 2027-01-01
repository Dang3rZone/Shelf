import {useEffect, useRef, useState} from 'react';
import {AppRegistry, BackHandler, Image, Text, tw, useController, Video, View} from '@ps5-react/core';

const FILES = ['books/quijote.epub', 'audio/tones.m4b', 'audio/tones.mp3'];
const SKIP = 10;
const PAGE = tw`w-[1144px] h-[640px]`; // 1716x960 on a screen 1920 wide, where text is 52
const EM = PAGE.height * 52 / 960;

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

const Hint = ({children}) => (
  <Text className="font-literata text-xl text-copper">
    {`${children}    Up, down: other file    Circle: exit    Made with MuPDF and FFmpeg`}
  </Text>
);

function Reader({file}) {
  const {book} = globalThis.__ps5ReactNative;
  const [{page, pages, image, error}, setView] = useState(() => {
    try {
      return {page: 0, pages: book.open(`/app0/${file}`, PAGE.width, PAGE.height, EM), image: book.draw(0)};
    } catch (failure) {
      return {page: 0, pages: 0, error: failure.message};
    }
  });

  useController(action => {
    const next = page + (action === 'right' || action === 'r1') - (action === 'left' || action === 'l1');
    if (next !== page && next >= 0 && next < pages) setView({page: next, pages, image: book.draw(next)});
  });

  return (
    <>
      {error ? <Text className="font-literata text-2xl text-light">{error}</Text> : <Image imageName={image} style={PAGE} />}
      <Hint>{`Page ${page + 1} of ${pages}    Left, right: turn the page`}</Hint>
    </>
  );
}

function Player({file}) {
  const audio = useRef(null);
  const [paused, setPaused] = useState(false);
  const [time, setTime] = useState({position: 0, duration: 0});
  const [error, setError] = useState('');

  const skip = seconds => {
    const status = audio.current.getStatus();
    if (!status) return;
    const position = Math.min(Math.max(status.position + seconds, 0), status.duration);
    audio.current.seek(position);
    setTime({position, duration: status.duration});
  };

  useController(action => {
    if (action === 'confirm') setPaused(!paused);
    if (action === 'left') skip(-SKIP);
    if (action === 'right') skip(SKIP);
  });

  return (
    <>
      <Video ref={audio} source={`/app0/${file}`} paused={paused} repeat className="w-px h-px"
        progressUpdateInterval={100}
        onProgress={({currentTime, seekableDuration}) => setTime({position: currentTime, duration: seekableDuration})}
        onError={event => setError(event.error)} />
      <Text className="font-literata text-4xl text-light">{file}</Text>
      <Text className="font-literata text-8xl text-light">{`${clock(time.position)} / ${clock(time.duration)}`}</Text>
      <Text className="font-literata text-2xl text-copper">{error || (paused ? 'Paused' : 'Playing')}</Text>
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

AppRegistry.registerComponent('shelf', () => App);
