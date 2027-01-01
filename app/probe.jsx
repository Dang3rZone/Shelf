// Throwaway probe for #5, part 3: which delete calls work, and can the app replace its own program file?
// Every run adds to /download0/probe3.txt. Shelf opening a second time shows the replaced eboot.bin works.
import {useEffect, useState} from 'react';
import {BackHandler, FileSystem, Text, View} from '@ps5-react/core';

const {book} = globalThis.__ps5ReactNative;
const OUTPUT = '/download0/probe3.txt';
const APP = '/data/homebrew/PPSA99817';
const PLACES = ['/download0', '/data', '/data/shelf', '/mnt/ext1/shelf', '/mnt/usb0/shelf', APP, '/app0'];

// The name goes first, so a crash shows which step it was.
async function step(name, run) {
  let result;
  FileSystem.appendFile(OUTPUT, `${name}: `);
  try {
    result = (await run()) ?? 'ok';
  } catch (error) {
    result = `FAILED ${error.message}`;
  }
  FileSystem.appendFile(OUTPUT, `${result}\n`);
}

const call = (name, path, to = '') => step(`${name} ${path}`, () => book.call(name, path, to));

async function place(dir) {
  const [folder, file] = [`${dir}/shelf-probe`, `${dir}/shelf-probe.txt`];
  FileSystem.writeFile(file, 'one');
  await call('lstat', file);
  await call('unlink', file);
  // The second probe left this folder behind.
  for (const name of ['rmdir', 'sceKernelRmdir']) {
    if (!FileSystem.exists(folder)) FileSystem.mkdir(folder);
    await call(name, folder);
  }
}

async function probe() {
  FileSystem.appendFile(OUTPUT, `\n=== ${Date.now()}\n`);
  for (const dir of PLACES) await step(`place ${dir}`, () => place(dir));

  const eboot = `${APP}/eboot.bin`;
  if (FileSystem.exists(`${eboot}.old`)) await call('unlink', `${eboot}.old`);
  await call('copy', eboot, `${eboot}.new`);
  await step('chmod eboot.bin.new', () => FileSystem.chmod(`${eboot}.new`, 0o777));
  await step('swap eboot.bin', () => {
    const [size, copied] = [eboot, `${eboot}.new`].map(path => FileSystem.stat(path).size);
    if (copied !== size) throw new Error(`copied ${copied} of ${size} bytes`);
    FileSystem.rename(eboot, `${eboot}.old`);
    FileSystem.rename(`${eboot}.new`, eboot);
    return `${copied} bytes`;
  });
  FileSystem.appendFile(OUTPUT, 'finished\n');
}

export function Probe() {
  const [state, setState] = useState('Probing');

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    const timer = setTimeout(() => probe().then(() => setState('Probe 3 finished')), 500);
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
