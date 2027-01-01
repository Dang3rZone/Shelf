import {useEffect, useState} from 'react';
import {Image, Path, Svg, Text, tw, useController, View} from '@ps5-react/core';
import {useCover} from './library.js';
import {Choices, speedList} from './panel.jsx';
import {openingPlace, soundProgress, usePlace} from './places.js';
import {useSleep} from './sleep.js';
import {useSound} from './sound.jsx';
import {clock, spoken} from './time.js';

const SKIP = 30;
const BACK_TO_START = 3; // seconds into a chapter until L1 goes to its start and not to the one before
const COVER = tw`w-[300px] h-[452px]`; // 450x678 on a screen 1920 wide
const SHELF = tw`w-[816px] h-[72px]`; // where the chapters stand

// The chapters as spines on a shelf, each as wide as it's long.
function Spines({chapters, current, position, duration}) {
  const gap = Math.min(SHELF.width / 136, SHELF.width / chapters.length / 4);
  const room = SHELF.width - gap * (chapters.length - 1);

  return (
    <View>
      <View className="flex-row items-end" style={{...SHELF, columnGap: gap}}>
        {chapters.map(({start, end}, index) => {
          const width = room * (end - start) / duration;
          return (
            <View key={index} className={index < current ? 'bg-copper' : 'bg-light/[.28]'}
              style={{width, height: SHELF.height * (index === current ? 1 : 0.7)}}>
              {index === current && <View className="h-full bg-copper" style={{width: width * (position - start) / (end - start)}} />}
            </View>
          );
        })}
      </View>
      <View className="h-[3px] bg-copper" />
    </View>
  );
}

const Dim = ({children}) => <Text className="font-atkinson text-[22px] text-light/[.72]">{children}</Text>;

export function Player({book}) {
  const cover = useCover(book, COVER.width, COVER.height);
  const [speed, setSpeed] = useState(openingPlace(book).speed ?? 1);
  const [volume, setVolume] = useState(1);
  const {position, duration, paused, error, seek, setPaused, sound} = useSound(book.parts, {
    length: book.seconds, at: openingPlace(book).at, rate: speed, volume, onEnd: () => setPaused(true),
  });
  usePlace(book, {progress: soundProgress(position, duration), at: position, speed});
  const [option, setOption] = useState(-1); // the one the D-pad is on, or -1 for the sound
  const [list, setList] = useState(null);

  const starts = book.chapters.length ? book.chapters : [{title: '', start: 0}];
  const chapters = starts.map(({title, start}, index) => (
    {title: title || (index || starts[1] ? `Chapter ${index + 1}` : book.title), start, end: starts[index + 1]?.start ?? duration}
  ));
  const current = Math.max(chapters.findLastIndex(({start}) => start <= position), 0);
  const {title, start, end} = chapters[current];
  const sleep = useSleep({paused, chapterLeft: (end - position) / speed, stop: () => setPaused(true)});
  useEffect(() => setVolume(sleep.volume), [sleep.volume]);
  const options = [chapters.length > 1 && {
    name: 'Chapters', chosen: current, pick: index => seek(chapters[index].start),
    choices: chapters.map(({title, start, end}) => ({label: title, detail: clock(end - start)})),
  }, speedList(speed, setSpeed), sleep.list].filter(Boolean);

  useController(action => {
    if (list) return;
    if (action === 'l1') seek(position - start > BACK_TO_START ? start : chapters[Math.max(current - 1, 0)].start);
    if (action === 'r1' && chapters[current + 1]) seek(chapters[current + 1].start);
    if (action === 'down') setOption(Math.max(option, 0));
    if (action === 'up') setOption(-1);
    const way = (action === 'right') - (action === 'left');
    if (way && option < 0) seek(position + way * SKIP);
    if (way && option >= 0) setOption(Math.max(Math.min(option + way, options.length - 1), 0));
    if (action === 'confirm' && option >= 0) setList(options[option]);
    if (action === 'confirm' && option < 0) {
      if (duration - position < 1) seek(0);
      setPaused(!paused);
    }
  });

  return (
    <>
      <View className="absolute left-[64px] top-[110px] w-[300px] h-[452px] items-center justify-end">
        {!!cover?.image && <Image imageName={cover.image} style={{width: cover.width, height: cover.height}} />}
      </View>
      <View className="absolute left-[400px] top-[110px] w-[816px] h-[500px] gap-4">
        {title !== book.title && <Dim>{book.title}</Dim>}
        <Text className={`font-literata text-light line-clamp-3 ${title.length <= 60 ? 'text-[42px]' : 'text-3xl'}`}>{title}</Text>
        <Dim>
          {error || (chapters.length > 1 ? `${spoken(end - position)} left in the chapter    ` : '') + `${spoken(duration - position)} left in the book`}
        </Dim>
        <View className="flex-1" />
        {duration > 0 && <Spines chapters={chapters} current={current} position={position} duration={duration} />}
        <View className="flex-row justify-between">
          <Dim>{clock(position)}</Dim>
          <Dim>{clock(duration)}</Dim>
        </View>
        <View className="flex-row items-center gap-6">
          <View className={`w-[84px] h-[84px] rounded-full items-center justify-center ${option < 0 ? 'bg-copper' : 'bg-light/[.28]'}`}>
            <Svg viewBox="0 0 24 24" className="w-[44px] h-[44px]">
              <Path d={paused ? 'M7 4 L20 12 L7 20 Z' : 'M6 4 H10 V20 H6 Z M14 4 H18 V20 H14 Z'} fill={option < 0 ? '#141210' : '#F2F0EB'} />
            </Svg>
          </View>
          {options.map(({name, value}, index) => (
            <View key={name} className={`h-[52px] px-6 rounded-full justify-center ${index === option ? 'bg-copper' : 'bg-light/[.28]'}`}>
              <Text className={`font-atkinson text-[22px] ${index === option ? 'text-ink' : 'text-light'}`}>{value ? `${name} ${value}` : name}</Text>
            </View>
          ))}
        </View>
      </View>
      {sound}
      {list && <Choices list={list} onClose={() => setList(null)} />}
    </>
  );
}
