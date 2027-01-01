// Throwaway probe for #5: which folders can the app list, write and open a book from?
// Every run adds to /download0/probe.txt, so a second run also shows if an app update keeps that folder.
import {useEffect, useState} from 'react';
import {BackHandler, FileSystem, Text, View} from '@ps5-react/core';

const {book} = globalThis.__ps5ReactNative;
const OUTPUT = '/download0/probe.txt';

const SHELVES = ['/data', '/mnt/ext0', '/mnt/ext1', ...Array.from({length: 8}, (_, slot) => `/mnt/usb${slot}`)]
  .map(drive => `${drive}/shelf`);
const LISTED = ['/data', '/data/homebrew', '/mnt', '/user/appmeta', '/app0', '/app0/books'];
const WRITTEN = ['/data', '/data/homebrew/PPSA99817', '/app0', '/user/appmeta/PPSA99817'];

// The name goes first, so a crash shows which step it was.
function step(name, run) {
  let result;
  FileSystem.appendFile(OUTPUT, `${name}: `);
  try {
    result = run();
  } catch (error) {
    result = `FAILED ${error.message}`;
  }
  FileSystem.appendFile(OUTPUT, `${result}\n`);
  return result;
}

const list = dir => step(`list ${dir}`, () => {
  const names = FileSystem.readDir(dir).map(({name}) => name);
  return `${names.length} [${names.slice(0, 15).join(', ')}]`;
});

const write = dir => step(`write ${dir}`, () => {
  const folder = `${dir}/shelf-probe`;
  FileSystem.mkdir(folder);
  FileSystem.writeFile(`${folder}/a`, 'ok', {sync: true});
  FileSystem.rename(`${folder}/a`, `${folder}/b`);
  const text = FileSystem.readFile(`${folder}/b`);
  FileSystem.remove(`${folder}/b`);
  FileSystem.remove(folder);
  return text;
});

const open = path => step(`open ${path}`, () => {
  const {pages, sounds} = book.open(path, 1716, 960, 52);
  return `${pages} pages, ${sounds} sounds`;
});

function probe() {
  FileSystem.appendFile(OUTPUT, `\n=== ${Date.now()}\n`);
  for (const dir of SHELVES) {
    if (step(`find ${dir}`, () => (FileSystem.exists(dir) ? 'there' : 'missing')) === 'missing') continue;
    list(dir);
    write(dir);
    open(`${dir}/heroes.epub`);
  }
  LISTED.forEach(list);
  WRITTEN.forEach(write);
  FileSystem.appendFile(OUTPUT, 'finished\n');
}

export function Probe() {
  const [state, setState] = useState('Probing');

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    const timer = setTimeout(() => {
      probe();
      setState('Probe finished. Leave Shelf open and read probe.txt');
    }, 500);
    return () => {
      listener.remove();
      clearTimeout(timer);
    };
  }, []);

  return (
    <View className="w-screen h-screen items-center justify-center bg-room">
      <Text className="font-literata text-4xl text-light">{state}</Text>
    </View>
  );
}
