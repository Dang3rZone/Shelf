// How fast you read, learned from the pages you turn.
import {load, save} from './state.js';

const SLOWEST = 5, FASTEST = 60; // letters a second. Slower is a book left open, faster is skipping
const SHORTEST = 200; // letters a page needs to say anything
const ENOUGH = 5, MEMORY = 50; // pages until it's known, and the ones it goes by

let speed = load('speed', {rate: 0, pages: 0});

/** You read a page with this many letters in this many seconds. */
export function learn(letters, seconds) {
  const rate = letters / seconds;
  if (letters < SHORTEST || rate < SLOWEST || rate > FASTEST) return;
  const pages = Math.min(speed.pages + 1, MEMORY);
  speed = {rate: speed.rate + (rate - speed.rate) / pages, pages};
  save('speed', speed);
}

/** The seconds you need for some letters, or 0 until that's known. */
export const secondsFor = letters => speed.pages < ENOUGH ? 0 : letters / speed.rate;
