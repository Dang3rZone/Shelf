import {useRef, useState} from 'react';
import {Video} from '@ps5-react/core';

/** Plays a file while `sound` is on screen. `props` go to the framework's Video. */
export function useSound(source, props) {
  const audio = useRef(null);
  const [paused, setPaused] = useState(false);
  const [{position, duration}, setTime] = useState({position: 0, duration: 0});
  const [error, setError] = useState('');

  const seek = seconds => {
    if (!duration) return;
    const target = Math.min(Math.max(seconds, 0), duration);
    audio.current.seek(target);
    setTime({position: target, duration});
  };

  return {
    position, duration, paused, error, seek, setPaused,
    sound: <Video ref={audio} source={source} paused={paused} className="w-px h-px"
      onProgress={({currentTime, seekableDuration}) => setTime({position: currentTime, duration: seekableDuration})}
      onError={event => setError(event.error)} {...props} />,
  };
}
