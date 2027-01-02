// Shelf's own updates, from its releases on GitHub.
import {Archives, Downloads, FileSystem, Http} from '@ps5-react/core';
import {titleId} from './app.json';
import {DRIVES} from './library.js';

const {shelf} = globalThis.__ps5ReactNative;

const RELEASE = 'https://api.github.com/repos/Dang3rZone/Shelf/releases/latest';
const VERSION_FILE = 'assets/version'; // CI writes a release's version in it. A build without one never looks for updates
const FOLDERS = ['homebrew/', 'etaHEN/games/', ''];

const version = FileSystem.readFile(`/app0/${VERSION_FILE}`).trim();

function isNewer(other) {
  const [mine, theirs] = [version, other].map(text => text.split('.').map(Number));
  const different = theirs.findIndex((part, index) => part !== mine[index]);
  return theirs[different] > mine[different];
}

// The folder Shelf runs from, where it can write. /app0 is the same one, but only to read.
function findHome() {
  const {size, modified} = FileSystem.stat(`/app0/${VERSION_FILE}`);
  return DRIVES.flatMap(drive => FOLDERS.map(folder => `${drive}/${folder}${titleId}`)).find(home => {
    const file = FileSystem.stat(`${home}/${VERSION_FILE}`);
    return file?.size === size && file.modified === modified;
  });
}

const workIn = home => `${home}/.update`;

async function findUpdate() {
  if (version === 'dev') return null;
  const home = findHome();
  if (home) FileSystem.removeAsync(workIn(home), {background: true}); // the version before this one
  const {tag_name: tag, body, assets} = await (await Http.request(RELEASE)).json();
  const {browser_download_url: url, digest} = assets.find(({name}) => name === 'shelf.zip');
  return isNewer(tag.slice(1)) ? {version: tag.slice(1), notes: body ?? '', url, sha256: digest.replace('sha256:', ''), home} : null;
}

/** The newer release as {version, notes, ...}, or null. Without internet there's none. */
export const update = findUpdate().catch(() => null);

// Puts each new file or folder where the old one was, the program last. When one fails, they all go back.
function swap(home, fresh, old) {
  const names = FileSystem.readDir(fresh).map(({name}) => name).sort((a, b) => (a === 'eboot.bin') - (b === 'eboot.bin'));
  const moved = [];
  const move = (from, to) => {
    if (!FileSystem.exists(from)) return;
    FileSystem.rename(from, to);
    moved.push([to, from]);
  };
  FileSystem.mkdir(old);
  try {
    for (const name of names) {
      move(`${home}/${name}`, `${old}/${name}`);
      move(`${fresh}/${name}`, `${home}/${name}`);
    }
  } catch (error) {
    for (const [from, to] of moved.reverse()) FileSystem.rename(from, to);
    throw error;
  }
}

/** Installs the release and starts it. Until the last step nothing of this version changes. `say` hears the progress. */
export async function install({home, url, sha256}, say) {
  if (!home) throw new Error("Shelf can't find its own folder. Get this version from GitHub.");
  const work = workIn(home), zip = `${work}/shelf.zip`, fresh = `${work}/new/${titleId}`;
  await FileSystem.removeAsync(work);
  FileSystem.mkdir(work);
  const download = Downloads.enqueue({url, destination: zip, sha256});
  download.subscribe(({received, total}) => say(`Downloading${total ? ` ${Math.floor(received / total * 100)}%` : ''}`));
  await download.done;
  say('Installing');
  await Archives.extract({sources: [zip], destination: `${work}/new`}).done;
  if (!FileSystem.exists(`${fresh}/eboot.bin`)) throw new Error('This release is broken.');
  swap(home, fresh, `${work}/old`);
  shelf.restart();
}
