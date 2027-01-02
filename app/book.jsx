import {useEffect, useMemo, useState} from 'react';
import {motion, Text, useController, View} from '@ps5-react/core';
import {openEpub} from './epub.js';
import {Look, pageOf, useLook} from './look.jsx';
import {lineUp} from './pair.js';
import {joinParts, keepPlace, openingPlace, placeOf} from './places.js';
import {Player} from './player.jsx';
import {Pages, Together} from './reader.jsx';

const MODES = ['Listen', 'Read', 'Together'];
const SHOWN = 2000; // milliseconds of the dock over a page
const WIDTH = 150; // of a mode in the dock, in Tailwind's pixels, so w-[150px]

// The modes of a book, over the page for a moment each time you change them.
function Dock({mode, able, presses}) {
  const [seen, setSeen] = useState(true);
  useEffect(() => {
    setSeen(true);
    const timer = setTimeout(() => setSeen(false), SHOWN);
    return () => clearTimeout(timer);
  }, [presses]);

  return (seen || mode === 'Listen') && (
    <View className="absolute inset-x-0 bottom-[6px] items-center">
      <View className="items-center gap-1 px-6 py-2 rounded-2xl bg-room">
        {!able.includes('Together') && (
          <Text className="font-atkinson text-[19px] text-light/[.72]">No sentence is lit: this book and its sound are two files</Text>
        )}
        <View className="flex-row items-center gap-4">
          <Text className="font-atkinson text-[19px] text-light/[.72]">L2</Text>
          <View className="flex-row">
            <motion.View initial={false} animate={{x: MODES.indexOf(mode) * WIDTH}}
              className="absolute left-0 top-0 w-[150px] h-[40px] rounded-full bg-copper" />
            {MODES.map(name => (
              <View key={name} className="w-[150px] h-[40px] items-center justify-center">
                <Text className={`font-atkinson text-[22px] ${name === mode ? 'text-ink' : able.includes(name) ? 'text-light' : 'text-light/[.28]'}`}>
                  {name}
                </Text>
              </View>
            ))}
          </View>
          <Text className="font-atkinson text-[19px] text-light/[.72]">R2</Text>
        </View>
      </View>
    </View>
  );
}

// The sound of an EPUB, as a book for the player. Its chapters are the ones of the contents that have some.
function soundOf(file, {parts, seconds, chapters, saidOn, placeAt}) {
  const starts = chapters.map(([title, , page]) => ({title, start: saidOn(page)})).sort((a, b) => a.start - b.start)
    .filter(({start}, index, all) => start !== all[index + 1]?.start);
  return {...file, parts, seconds, placeAt, chapters: starts.map((chapter, index) => index ? chapter : {...chapter, start: 0})};
}

/** An open book, to listen to, to read, or both at once. L2 and R2 change between the ones it can do and keep the place. */
export function Book({file}) {
  const [look, setLook] = useLook();
  const [choosing, setChoosing] = useState(false);
  const [presses, setPresses] = useState(0); // of L2 and R2

  // Its file for a mode, which has a place of its own in there.
  const fileOf = mode => mode === 'Listen' && file.audio || file;
  // Its pages for a mode. Only Read can have two at a time, and an audiobook apart needs none.
  const lay = (mode, look, opened) => {
    if (!fileOf(mode).text) return opened;
    const page = pageOf(mode === 'Read' ? look : {...look, pages: 0});
    return JSON.stringify(opened?.look) === JSON.stringify(page) ? opened : openEpub(file, page);
  };

  const [{mode, able, opened, start}, setOpen] = useState(() => {
    const first = file.sound ? lay('Together', look) : undefined; // some say they have sound and don't
    const speaks = !!first?.parts?.length;
    const able = MODES.filter(mode => ({Listen: !file.text || file.audio || speaks, Read: file.text, Together: speaks})[mode]);
    const saved = placeOf(file).mode, mode = able.includes(saved) ? saved : able.at(-1);
    if (speaks) joinParts(file, first);
    return {mode, able, opened: lay(mode, look, first), start: openingPlace(fileOf(mode))};
  });

  const change = next => {
    const from = placeOf(fileOf(mode)), to = placeOf(fileOf(next));
    const cross = pages => file.audio ? lineUp(pages, file.audio) : pages;
    let start = to;
    // Only one layout is open, so the page you leave has to be found before the next one.
    if (mode === 'Read' && !opened.error) start = {...to, at: cross(opened).toAt(opened.find(from), to.at)};
    const laid = lay(next, look, opened);
    if (next === 'Read' && !laid.error)
      start = laid.placeOn(cross(laid).toPage(from.at ?? 0, to.chapter === undefined ? undefined : laid.find(to)));
    keepPlace(file, {mode: next});
    setChoosing(false);
    setOpen({mode: next, able, opened: laid, start});
  };

  useController(action => {
    const step = {l2: -1, r2: 1}[action];
    if (!step) return;
    setPresses(presses + 1);
    const next = able[able.indexOf(mode) + step];
    if (next) change(next);
  });

  const voice = useMemo(() => mode === 'Listen' && (file.audio ?? (file.text ? soundOf(file, opened) : file)), [mode, opened]);
  const onLook = change => {
    setLook(change);
    setOpen({mode, able, opened: lay(mode, {...look, ...change}, opened), start});
  };
  const shared = {file, opened, start, busy: choosing, onOptions: () => setChoosing(true)};

  // Under the player's lists, but over a page. The key keeps it the same one, so it slides.
  const dock = able.length > 1 && <Dock key="dock" mode={mode} able={able} presses={presses} />;

  return (
    <>
      {voice && dock}
      {voice ? <Player book={voice} start={start} />
        : opened.error ? <Text className="font-literata text-2xl text-light">{opened.error}</Text>
        : mode === 'Read' ? <Pages {...shared} look={look} onLook={onLook} /> : <Together {...shared} />}
      {!voice && dock}
      {choosing && <Look look={look} onePage={mode === 'Together'} onChange={onLook} onClose={() => setChoosing(false)} />}
    </>
  );
}
