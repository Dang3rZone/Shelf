// Throwaway probe for #5, part 2: can the app delete, overwrite, and replace its own program file?
// Every run adds to /download0/probe2.txt. Shelf opening a second time shows the replaced eboot.bin works.
import {useEffect, useState} from 'react';
import {BackHandler, FileSystem, Text, View} from '@ps5-react/core';

const {book} = globalThis.__ps5ReactNative;
const OUTPUT = '/download0/probe2.txt';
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

async function place(dir) {
  const [folder, file, next] = ['shelf-probe', 'shelf-probe.txt', 'shelf-probe.new'].map(name => `${dir}/${name}`);
  // What the first probe couldn't delete.
  if (FileSystem.exists(`${folder}/b`)) await step(`unlink ${folder}/b`, () => book.unlink(`${folder}/b`));
  await step(`folder ${folder}`, () => {
    if (!FileSystem.exists(folder)) FileSystem.mkdir(folder);
    FileSystem.remove(folder);
  });
  await step(`overwrite ${file}`, () => {
    FileSystem.writeFile(file, 'one');
    FileSystem.writeFile(file, 'two');
    FileSystem.writeFile(next, 'three', {sync: true});
    FileSystem.rename(next, file);
    return FileSystem.readFile(file);
  });
  await step(`unlink ${file}`, () => book.unlink(file));
}

async function probe() {
  FileSystem.appendFile(OUTPUT, `\n=== ${Date.now()}\n`);
  for (const dir of PLACES) await place(dir);

  const eboot = `${APP}/eboot.bin`;
  if (FileSystem.exists(`${eboot}.old`)) await step('unlink eboot.bin.old', () => book.unlink(`${eboot}.old`));
  await step('replace eboot.bin', async () => {
    await FileSystem.copyAsync(eboot, `${eboot}.new`).done;
    FileSystem.chmod(`${eboot}.new`, 0o777);
    FileSystem.rename(eboot, `${eboot}.old`);
    FileSystem.rename(`${eboot}.new`, eboot);
    return `${FileSystem.stat(eboot).size} bytes, was ${FileSystem.stat(`${eboot}.old`).size}`;
  });
  FileSystem.appendFile(OUTPUT, 'finished\n');
}

export function Probe() {
  const [state, setState] = useState('Probing');

  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    const timer = setTimeout(() => probe().then(() => setState('Probe 2 finished')), 500);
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
