import {useEffect, useState} from 'react';

const TICK = 0.5, FADE = 10; // seconds
const MINUTES = [15, 30, 45, 60];
const CHAPTER = 'chapter';

/**
 * Stops the sound after some minutes of listening, or when `chapterLeft` seconds are over, and fades it out first.
 * Gives its `volume` and the `list` of times for Choices.
 */
export function useSleep({paused, chapterLeft, stop}) {
  const [timer, setTimer] = useState(null); // the seconds left, or CHAPTER
  const left = timer === CHAPTER ? chapterLeft : timer;
  const counts = !paused && typeof timer === 'number';

  useEffect(() => {
    if (!counts) return undefined;
    const ticking = setInterval(() => setTimer(timer => timer === null || timer === CHAPTER ? timer : timer - TICK), TICK * 1000);
    return () => clearInterval(ticking);
  }, [counts]);

  useEffect(() => {
    if (left === null || left > TICK) return;
    setTimer(null);
    stop();
  }, [left]);

  return {
    volume: left === null ? 1 : Math.min(left / FADE, 1),
    list: {
      name: 'Sleep', value: timer === null ? 'off' : timer === CHAPTER ? 'at the end of the chapter' : `in ${Math.ceil(timer / 60)} min`,
      chosen: 0, pick: index => setTimer([null, ...MINUTES.map(minutes => minutes * 60), CHAPTER][index]),
      choices: ['Off', ...MINUTES.map(minutes => `${minutes} min`), 'End of the chapter'].map(label => ({label})),
    },
  };
}
