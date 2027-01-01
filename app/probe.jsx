import {useEffect, useState} from 'react';
import {Archives, BackHandler, Downloads, FileSystem, Http, Text, useController, View} from '@ps5-react/core';

const LOG = '/download0/probe26.txt';
const HAUL = 'https://github.com/Dang3rZone/Haul/releases/latest/download/payloads.json';
const say = line => FileSystem.appendFile(LOG, `${line}\n`);

async function step(name, run) {
  const start = performance.now();
  let result;
  try {
    result = await run();
  } catch (error) {
    result = `FAILED ${error.message}`;
  }
  say(`${name}: ${result} (${Math.round(performance.now() - start)} ms)`);
}

const status = url => async () => {
  const answer = await Http.request(url);
  return `${answer.status} ${(await answer.text()).slice(0, 80).replace(/\s+/g, ' ')}`;
};

async function probe() {
  say(`=== start, files left: ${FileSystem.readDir('/download0').map(({name}) => name).join(' ')}`);
  await step('api.github.com', status('https://api.github.com/repos/Dang3rZone/Shelf'));
  const file = `/download0/haul-${Date.now()}.elf`;
  await step('download', async () => {
    const {url, checksum} = (await (await Http.request(HAUL)).json()).payloads[0];
    await Downloads.enqueue({url, destination: file, sha256: checksum}).done;
    const {size} = FileSystem.stat(file);
    FileSystem.writeFile(file, '');
    return `${size} bytes, checksum right`;
  });
  for (const folder of ['/download0', '/data/homebrew/PPSA99817']) {
    await step(`unpack 60 MB in ${folder}`, async () => {
      const destination = `${folder}/pack-${Date.now()}`;
      await Archives.extract({sources: ['/app0/assets/pack.zip'], destination}).done;
      const names = FileSystem.readDir(destination).map(({name}) => name).join(' ');
      FileSystem.writeFile(`${destination}/PACK/eboot.bin`, ''); // the app can't delete, but it can give the room back
      return names;
    });
  }
  await step('self signed, has to fail', status('https://self-signed.badssl.com/'));
  await step('wrong host, has to fail', status('https://wrong.host.badssl.com/'));
  say('finished');
}

/** Throwaway, for #26: what Shelf needs to update itself. */
export function Probe() {
  const [text, setText] = useState('Probe running, it can take a few minutes');

  useEffect(() => { probe().then(() => setText('Probe finished. Cross: start Shelf again from inside. Circle: close.')); }, []);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    return () => listener.remove();
  }, []);

  useController(action => {
    if (action !== 'confirm') return;
    say('loadExec');
    say(`loadExec answered ${globalThis.__ps5ReactNative.shelf.loadExec()}`);
  });

  return (
    <View className="w-screen h-screen items-center justify-center bg-room">
      <Text className="font-atkinson text-2xl text-light">{text}</Text>
    </View>
  );
}
