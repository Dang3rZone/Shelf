import {useEffect, useMemo, useRef, useState} from 'react';
import {BackHandler, Image, Text, useController, View} from '@ps5-react/core';
import {openEpub} from './epub.js';
import {Look, PAGE, pageOf, useLook} from './look.jsx';
import {Ribbon, useMarks} from './marks.jsx';
import {Choices, speedList} from './panel.jsx';
import {joinParts, openingPlace, soundProgress, usePlace} from './places.js';
import {useSound} from './sound.jsx';
import {learn, secondsFor} from './speed.js';
import {clock, spoken} from './time.js';

const {book} = globalThis.__ps5ReactNative;

const SKIP = 10;

const Line = ({left, right}) => (
  <View className="flex-row gap-6" style={{width: PAGE.width}}>
    <Text className="flex-1 font-atkinson text-[19px] text-light/[.72] truncate">{left}</Text>
    <Text className="font-atkinson text-[19px] text-light/[.72]">{right}</Text>
  </View>
);

const percent = ({progress}) => `${Math.round(progress * 100)}%`;

// On the top right of a page that's `width` wide.
const PageRibbon = ({left = 0, width}) => <View className="absolute top-0" style={{left: left + width * 0.94}}><Ribbon /></View>;

// The links of the pages on screen, {uri, parts: [[left, top, width, height]]} each.
function linksOn(pages, width) {
  const links = [];
  pages.forEach((page, side) => {
    for (const [uri, left, top, ...size] of book.links(page)) {
      if (links.at(-1)?.uri !== uri) links.push({uri, parts: []});
      links.at(-1).parts.push([left + side * (PAGE.width - width), top, ...size]);
    }
  });
  return links;
}

const chapterOn = (chapters, page) => chapters.findLastIndex(([, , start]) => start <= page);

// What Triangle opens: the contents, in a book that has them, and its bookmarks.
const listsOf = (chapters, current, go, marks) => chapters.length ? [{
  name: 'Contents', chosen: Math.max(current, 0), pick: index => go(chapters[index][2]),
  choices: chapters.map(([title, level, start]) => ({label: '    '.repeat(level) + title, detail: `${start + 1}`})),
}, marks] : [marks];

// Circle calls `back` while there's something to go back from, before it goes back to the shelf.
function useBack(something, back) {
  useEffect(() => {
    if (!something) return undefined;
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      back();
      return true;
    });
    return () => listener.remove();
  });
}

function Pages({file, opened: {pages, chapters}, opened, look, onLook, onOptions, busy}) {
  const step = look.pages + 1, last = Math.max(pages - 1, 1), {width, height} = pageOf(look);
  // The place is the first word of a page. It stays the same until you turn one, so the text can change around it.
  const at = page => {
    const [chapter, word] = book.place(page);
    return {page, opened, chapter, word};
  };
  const [place, setPlace] = useState(() => {
    const {chapter, word, progress} = openingPlace(file);
    return chapter === undefined ? at(Math.round(progress * last)) : {chapter, word};
  });
  const found = useMemo(() => place.opened === opened ? place.page : book.find(place.chapter, place.word), [place, opened]);
  const page = found - found % step;
  const shown = useMemo(() => [page, page + 1].slice(0, Math.min(step, pages - page)), [page, opened]);
  const images = useMemo(() => shown.map((page, side) => book.draw(page, -1, side)), [shown]);
  const {letters, usual} = useMemo(() => {
    const texts = shown.map(page => book.place(page));
    return {letters: texts.reduce((sum, [, , letters]) => sum + letters, 0), usual: texts[0][3]};
  }, [shown]);
  const links = useMemo(() => linksOn(shown, width), [shown]);
  const [picked, setPicked] = useState(-1); // one of the links
  const [before, setBefore] = useState([]); // the places of the links you followed
  const [open, setOpen] = useState(false);

  const since = useRef(0); // when these pages came on screen
  useEffect(() => { since.current = performance.now(); }, [shown]);

  const progress = Math.min(page + step - 1, last) / last;
  usePlace(file, {progress, chapter: place.chapter, word: place.word});

  const current = chapterOn(chapters, page), [title, level] = chapters[current] ?? [file.title, 0];
  const end = chapters.slice(current + 1).find(([, other, start]) => other <= level && start > page)?.[2] ?? pages;

  const show = place => {
    setPlace(place);
    setPicked(-1);
  };
  const turn = next => next >= 0 && next < pages && show(at(next));

  const marks = useMarks(file, {here: {label: title, progress, chapter: place.chapter, word: place.word}, detail: percent, go: show});
  const marked = useMemo(() => marks.marks.map(({chapter, word}) => book.find(chapter, word)), [marks.marks, opened]);

  useController(action => {
    if (open || busy) return;
    if (action === 'right' || action === 'r1') {
      if (page + step < pages) learn(letters, (performance.now() - since.current) / 1000);
      turn(page + step);
    }
    if (action === 'left' || action === 'l1') turn(page - step);
    if (action === 'down' && picked < links.length - 1) setPicked(picked + 1);
    if (action === 'up' && picked >= 0) setPicked(picked - 1);
    if (action === 'confirm' && links[picked]) {
      const target = book.resolve(links[picked].uri);
      if (target >= 0) {
        setBefore([...before, place]);
        turn(target);
      }
    }
    if (action === 'square') onLook({pages: 1 - look.pages});
    if (action === 'triangle') setOpen(true);
    if (action === 'options') onOptions();
  });

  useBack(before.length && !open && !busy, () => {
    show(before.at(-1));
    setBefore(before.slice(0, -1));
  });

  const chapterLeft = secondsFor((end - page) * usual), bookLeft = secondsFor((pages - page) * usual);
  const buttons = [
    before.length && 'Circle: back to the link', links[picked] ? 'Cross: go there' : links.length && 'Down: links',
    'Triangle: contents', `Square: ${look.pages ? 'one page' : 'two pages'}`, 'Options: text',
  ];

  return (
    <>
      <View className="flex-row justify-between" style={PAGE}>
        {images.map(image => <Image key={image} imageName={image} style={{width, height}} />)}
        {shown.map((page, side) => marked.includes(page) && <PageRibbon key={page} left={side * (PAGE.width - width)} width={width} />)}
        {links[picked]?.parts.map(([left, top, width, height]) => (
          <View key={`${left} ${top}`} className="absolute border-2 border-copper rounded" style={{left, top, width, height}} />
        ))}
      </View>
      <Line left={[title, `${page + 1} of ${pages}`, chapterLeft && `${spoken(chapterLeft)} left in the chapter`,
        bookLeft && `${spoken(bookLeft)} in the book`].filter(Boolean).join('    ')} right={buttons.filter(Boolean).join('    ')} />
      {open && <Choices lists={listsOf(chapters, current, turn, marks)} onClose={() => setOpen(false)} />}
    </>
  );
}

// The page follows the voice, until you pick a sentence.
function Together({file, opened, onOptions, busy}) {
  const {parts, chapters, sentences, heard, said, saidOn} = opened;
  const [start] = useState(() => {
    joinParts(file, parts);
    return openingPlace(file);
  });
  const [speed, setSpeed] = useState(start.speed ?? 1);
  const {part, position, duration, paused, error, seek, setPaused, toggle, sound} = useSound(parts, {
    length: opened.seconds, at: start.at, rate: speed, progressUpdateInterval: 100,
  });
  const progress = soundProgress(position, duration);
  usePlace(file, {progress, at: position, speed});

  const [picked, setPicked] = useState(null); // a sentence
  const [sentence, page] = picked === null ? heard(position, part) : [picked, heard(said(picked))[1]];
  const image = useMemo(() => book.draw(page, sentence, 0), [page, sentence, opened]);
  const current = chapterOn(chapters, page), title = chapters[current]?.[0] ?? file.title;

  const go = at => {
    setPicked(null);
    seek(at);
  };
  const [open, setOpen] = useState(null); // the button of the lists on screen
  const marks = useMarks(file, {here: {label: title, progress, at: position}, detail: percent, go: ({at}) => go(at)});
  const marked = useMemo(() => marks.marks.map(({at}) => heard(at)[1]), [marks.marks, opened]);
  const lists = {
    square: [speedList(speed, setSpeed)],
    triangle: listsOf(chapters, current, page => go(saidOn(page)), marks),
  };

  useController(action => {
    if (open || busy) return;
    if (action === 'confirm' && picked === null) toggle();
    if (action === 'confirm' && picked !== null) {
      go(said(picked));
      setPaused(false);
    }
    if (action === 'up' || action === 'down') setPicked(Math.max(Math.min(sentence + (action === 'up' ? -1 : 1), sentences - 1), 0));
    if (action === 'left') go(position - SKIP);
    if (action === 'right') go(position + SKIP);
    if (lists[action]) setOpen(action);
    if (action === 'options') onOptions();
  });
  useBack(picked !== null && !open && !busy, () => setPicked(null));

  return (
    <>
      {sound}
      <View style={PAGE}>
        <Image imageName={image} style={PAGE} />
        {marked.includes(page) && <PageRibbon width={PAGE.width} />}
      </View>
      <Line left={`${error || (paused ? 'Paused' : 'Playing')} ${clock(position)} / ${clock(duration)}    ${title}`}
        right={picked === null ? 'Cross: pause    Down: pick a sentence    Triangle: contents    Square: speed    Options: text'
          : 'Cross: play from this sentence    Circle: back to the voice'} />
      {open && <Choices lists={lists[open]} onClose={() => setOpen(null)} />}
    </>
  );
}

/** An open book, with the look you chose for all of them. */
export function Reader({file}) {
  const [look, setLook] = useLook();
  const [choosing, setChoosing] = useState(false);
  const shown = file.sound ? {...look, pages: 0} : look; // which has one page at a time
  const opened = useMemo(() => openEpub(file, pageOf(shown)), [file, look]);

  if (opened.error) return <Text className="font-literata text-2xl text-light">{opened.error}</Text>;
  const shared = {file, opened, busy: choosing, onOptions: () => setChoosing(true)};
  return (
    <>
      {opened.parts.length ? <Together {...shared} /> : <Pages {...shared} look={shown} onLook={setLook} />}
      {choosing && <Look look={shown} onePage={file.sound} onChange={setLook} onClose={() => setChoosing(false)} />}
    </>
  );
}
