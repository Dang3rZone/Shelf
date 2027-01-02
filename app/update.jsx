import {useEffect, useState} from 'react';
import {Text, useController, View} from '@ps5-react/core';
import {Panel} from './panel.jsx';
import {install, update as found} from './update.js';

const LINES = 12; // of what changed

/** The newer release of Shelf, or null. */
export function useUpdate() {
  const [update, setUpdate] = useState(null);
  useEffect(() => { found.then(setUpdate); }, []);
  return update;
}

/** What changed in it, and Cross to install it. */
export function Update({update, onClose}) {
  const [{busy, text}, setState] = useState({text: 'Cross: update now. Your books and your places stay.'});

  useController(action => {
    if (action !== 'confirm' || busy) return;
    const say = text => setState({busy: true, text});
    say('Downloading');
    install(update, say).then(() => 'Updated. Close Shelf and open it again.', ({message}) => `${message} Cross: try again.`)
      .then(text => setState({text}));
  });

  return (
    <Panel titles={[`Shelf ${update.version}`]} onClose={busy ? () => {} : onClose}>
      <View className="gap-3">
        {update.notes.split('\n').filter(line => line.trim()).slice(0, LINES).map((line, index) => (
          <Text key={index} className="font-atkinson text-[22px] text-light">{line.trim()}</Text>
        ))}
        <Text className="font-atkinson text-[22px] text-copper pt-4">{text}</Text>
      </View>
    </Panel>
  );
}
