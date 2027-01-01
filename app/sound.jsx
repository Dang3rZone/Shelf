import {useRef, useState} from 'react';
import {Video} from '@ps5-react/core';

/**
 * Plays files one after another, as if they were one, while `sound` is on screen. `parts` are [{path, start}], and
 * `length` is how long they are together, which a single file says by itself. It starts `at` seconds. Other props go to the framework's Video.
 */
export function useSound(parts, {length = 0, at = 0, onEnd, ...props}) {
  const audio = useRef(null);
  const [paused, setPaused] = useState(false);
  const locate = position => {
    const part = parts.findLastIndex(({start}) => start <= position);
    return {part, from: position - parts[part].start, position};
  };
  const [{part, from, position, duration}, setPlace] = useState(() => ({...locate(at), duration: length}));
  const [error, setError] = useState('');
  const {path, start} = parts[part];

  const seek = seconds => {
    if (!duration) return;
    const next = locate(Math.min(Math.max(seconds, 0), duration));
    if (next.part === part) audio.current.seek(next.from);
    setPlace({...next, duration});
  };

  const playNext = () => {
    if (parts[part + 1]) return setPlace({...locate(parts[part + 1].start), duration});
    setPlace({part, from, position: duration, duration});
    onEnd?.();
  };

  // The player tells an old time while it skips, and its last one after its end, when the next part is on.
  const move = ({currentTime, seekableDuration}) => {
    if (audio.current?.getStatus()?.seeking) return;
    setPlace(place => place.part === part ? {
      part, from, position: start + currentTime, duration: parts.length > 1 ? length : seekableDuration,
    } : place);
  };

  return {
    position, duration, paused, error, seek, setPaused,
    sound: <Video key={path} ref={audio} source={path} startTime={from} paused={paused} className="w-px h-px"
      onProgress={move} onEnd={playNext} onError={event => setError(event.error)} {...props} />,
  };
}
