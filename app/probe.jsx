import {useEffect, useState} from 'react';
import {Archives, BackHandler, Downloads, FileSystem, Http, Text, View} from '@ps5-react/core';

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

// The first start asks with the console's certificates, then Shelf starts itself again and asks with ours.
const OURS = '/download0/probe-roots';

async function probe() {
  const ours = FileSystem.exists(OURS);
  say(`=== start with ${ours ? 'our own' : "the console's"} certificates`);
  await step('api.github.com', status('https://api.github.com/repos/Dang3rZone/Shelf'));
  const file = `/download0/haul-${Date.now()}.elf`;
  await step('download', async () => {
    const {url, checksum} = (await (await Http.request(HAUL)).json()).payloads[0];
    await Downloads.enqueue({url, destination: file, sha256: checksum}).done;
    const {size} = FileSystem.stat(file);
    FileSystem.remove(file);
    return `${size} bytes, checksum right`;
  });
  await step('self signed, has to fail', status('https://self-signed.badssl.com/'));
  await step('wrong host, has to fail', status('https://wrong.host.badssl.com/'));
  if (ours) {
    FileSystem.remove(OURS);
    return say('finished');
  }
  for (const folder of ['/download0', '/data/homebrew/PPSA99817']) {
    await step(`unpack 60 MB in ${folder}`, async () => {
      const destination = `${folder}/pack-${Date.now()}`;
      await Archives.extract({sources: ['/app0/assets/pack.zip'], destination}).done;
      const names = FileSystem.readDir(destination).map(({name}) => name).join(' ');
      await FileSystem.removeAsync(destination);
      return `${names}, deleted ${!FileSystem.exists(destination)}`;
    });
  }
  FileSystem.writeFile(OURS, '');
  if (!FileSystem.exists(OURS)) return say('no second start');
  say(`second start ${globalThis.__ps5ReactNative.shelf.loadExec()}`);
}

/** Throwaway, for #26: what Shelf needs to update itself. */
export function Probe() {
  const [text, setText] = useState('Probe running. Shelf closes and opens again by itself once. It can take a few minutes.');

  useEffect(() => { probe().then(() => setText('Probe finished. Circle: close.')); }, []);
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    return () => listener.remove();
  }, []);

  return (
    <View className="w-screen h-screen items-center justify-center bg-room">
      <Text className="font-atkinson text-2xl text-light">{text}</Text>
    </View>
  );
}
