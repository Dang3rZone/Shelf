import {useEffect, useRef, useState} from 'react';
import {AppRegistry, BackHandler, Text, useController, Video, View} from '@ps5-react/core';

const FILES = ['tones.m4b', 'tones.mp3'];
const SKIP = 10;

const clock = seconds => `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;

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
      <Video ref={audio} source={`/app0/audio/${file}`} paused={paused} repeat className="w-px h-px"
        progressUpdateInterval={100}
        onProgress={({currentTime, seekableDuration}) => setTime({position: currentTime, duration: seekableDuration})}
        onError={event => setError(event.error)} />
      <Text className="font-literata text-4xl text-paper">{file}</Text>
      <Text className="font-literata text-8xl text-paper">{`${clock(time.position)} / ${clock(time.duration)}`}</Text>
      <Text className="font-literata text-2xl text-copper">{error || (paused ? 'Paused' : 'Playing')}</Text>
    </>
  );
}

function App() {
  const [index, setIndex] = useState(0);

  // Circle leaves Shelf when no screen has taken it.
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    return () => listener.remove();
  }, []);

  useController(action => {
    if (action === 'up' || action === 'down') setIndex((index + 1) % FILES.length);
  });

  return (
    <View className="w-screen h-screen items-center justify-center gap-4 bg-ink">
      <Player key={index} file={FILES[index]} />
      <Text className="font-literata text-2xl text-copper">
        {`Cross: play or pause    Left, right: ${SKIP} seconds    Up, down: other file    Circle: exit`}
      </Text>
    </View>
  );
}

AppRegistry.registerComponent('shelf', () => App);
