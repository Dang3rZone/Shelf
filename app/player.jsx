import {useEffect, useState} from 'react';
import {Image, Text, tw, useController, View} from '@ps5-react/core';
import {Icon} from './icon.jsx';
import {useCover} from './library.js';
import {Button, Choices, speedList} from './panel.jsx';
import {Ribbon, useMarks} from './marks.jsx';
import {soundProgress, usePlace} from './places.js';
import {useSleep} from './sleep.js';
import {useSound} from './sound.jsx';
import {clock, spoken} from './time.js';

const SKIP = 30;
const BACK_TO_START = 3; // seconds into a chapter until L1 goes to its start and not to the one before
const COVER = tw`w-[300px] h-[452px]`; // 450x678 on a screen 1920 wide
const SHELF = tw`w-[816px] h-[72px]`; // where the chapters stand
const {width: RIBBON} = tw`w-[36px]`;

// The chapters as spines on a shelf, each as wide as it's long, with a ribbon over each bookmark.
function Spines({chapters, marks, current, position, duration}) {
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
      {marks.map(({at}) => {
        const chapter = Math.max(chapters.findLastIndex(({start}) => start <= at), 0);
        return <View key={at} className="absolute top-[-44px]" style={{left: gap * chapter + room * at / duration - RIBBON / 2}}><Ribbon /></View>;
      })}
    </View>
  );
}

const Dim = ({children}) => <Text className="font-atkinson text-[22px] text-light/[.72]">{children}</Text>;

/** Plays a book from `start`, {at, speed}. An EPUB with sound has `placeAt`, for bookmarks that work in its pages too. */
export function Player({book, start: opening}) {
  const cover = useCover(book, COVER.width, COVER.height);
  const [speed, setSpeed] = useState(opening.speed ?? 1);
  const [volume, setVolume] = useState(1);
  const {position, duration, paused, error, seek, setPaused, toggle, sound} = useSound(book.parts, {
    length: book.seconds, at: opening.at, rate: speed, volume,
  });
  usePlace(book, {progress: soundProgress(position, duration), at: position, speed});
  const [open, setOpen] = useState(null); // the button of the lists on screen

  const starts = book.chapters.length ? book.chapters : [{title: '', start: 0}];
  const chapters = starts.map(({title, start}, index) => (
    {title: title || (index || starts[1] ? `Chapter ${index + 1}` : book.title), start, end: starts[index + 1]?.start ?? duration}
  ));
  const current = Math.max(chapters.findLastIndex(({start}) => start <= position), 0);
  const {title, start, end} = chapters[current];
  const sleep = useSleep({paused, chapterLeft: (end - position) / speed, stop: () => setPaused(true)});
  useEffect(() => setVolume(sleep.volume), [sleep.volume]);
  const marks = useMarks(book, {
    here: () => ({label: title, progress: soundProgress(position, duration), at: position, ...book.placeAt?.(position)}),
    detail: ({at}) => clock(at), go: ({at}) => seek(at),
  });
  const lists = {
    triangle: [...chapters.length > 1 ? [{
      name: 'Chapters', chosen: current, pick: index => seek(chapters[index].start),
      choices: chapters.map(({title, start, end}) => ({label: title, detail: clock(end - start)})),
    }] : [], marks],
    square: [speedList(speed, setSpeed)],
    options: [sleep.list],
  };

  useController(action => {
    if (open) return;
    if (action === 'l1') seek(position - start > BACK_TO_START ? start : chapters[Math.max(current - 1, 0)].start);
    if (action === 'r1' && chapters[current + 1]) seek(chapters[current + 1].start);
    if (action === 'left') seek(position - SKIP);
    if (action === 'right') seek(position + SKIP);
    if (lists[action]) setOpen(action);
    if (action === 'confirm') toggle();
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
        {duration > 0 && <Spines chapters={chapters} marks={marks.marks} current={current} position={position} duration={duration} />}
        <View className="flex-row justify-between">
          <Dim>{clock(position)}</Dim>
          <Dim>{clock(duration)}</Dim>
        </View>
        <View className="flex-row items-center gap-6">
          <View className="w-[84px] h-[84px] rounded-full items-center justify-center bg-copper">
            <Icon d={paused ? 'M7 3 L21 12 L7 21 Z' : 'M5 3 H10 V21 H5 Z M14 3 H19 V21 H14 Z'} size={tw`w-[72px] h-[72px]`} fill="#141210" />
          </View>
          {Object.entries(lists).map(([button, [{name, value}]]) => (
            <Button key={button} button={button}>{value ? `${name} ${value}` : name}</Button>
          ))}
        </View>
      </View>
      {sound}
      {open && <Choices lists={lists[open]} onClose={() => setOpen(null)} />}
    </>
  );
}
