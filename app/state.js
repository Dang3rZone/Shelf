// What Shelf remembers, a file for each name in /download0, where an update of Shelf doesn't reach.
import {FileSystem} from '@ps5-react/core';

/** What was saved with that name, or `first` when nothing was. */
export function load(name, first) {
  try {
    return JSON.parse(FileSystem.readFile(`/download0/${name}.json`));
  } catch {
    return first;
  }
}

/** Whole or not at all: a console without power never leaves half a file. */
export function save(name, state) {
  const file = `/download0/${name}.json`;
  FileSystem.writeFile(`${file}.new`, JSON.stringify(state), {sync: true});
  FileSystem.rename(`${file}.new`, file);
}
