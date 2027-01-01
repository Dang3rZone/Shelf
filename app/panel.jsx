import {useEffect, useState} from 'react';
import {BackHandler, Text, useController, View} from '@ps5-react/core';

const ROWS = 11; // on screen

/** Covers the right side of the screen. Circle closes it. */
export function Panel({title, onClose, children}) {
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => listener.remove();
  });

  return (
    <View className="absolute right-0 top-0 bottom-0 w-[560px] px-8 pt-8 bg-room">
      <Text className="font-literata text-3xl text-light pb-4">{title}</Text>
      {children}
    </View>
  );
}

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

/** The speeds of a book's sound, as a list for Choices. */
export const speedList = (speed, pick) => ({
  name: 'Speed', value: `${speed}x`, chosen: SPEEDS.indexOf(speed), pick: index => pick(SPEEDS[index]),
  choices: SPEEDS.map(speed => ({label: `${speed}x`})),
});

/** Picks one of a list, {name, choices: [{label, detail}], chosen, pick}, and closes. */
export function Choices({list: {name, choices, chosen, pick}, onClose}) {
  const [selected, setSelected] = useState(chosen);
  const last = choices.length - 1;
  const top = Math.max(Math.min(selected - Math.floor(ROWS / 2), last - ROWS + 1), 0);

  useController(action => {
    const moves = {up: -1, down: 1, l1: -ROWS, r1: ROWS};
    if (moves[action]) setSelected(Math.max(Math.min(selected + moves[action], last), 0));
    if (action === 'confirm') {
      pick(selected);
      onClose();
    }
  });

  return (
    <Panel title={name} onClose={onClose}>
      {choices.slice(top, top + ROWS).map(({label, detail}, place) => (
        <View key={top + place} className={`flex-row items-center h-[52px] px-4 gap-4 ${top + place === selected ? 'bg-light' : ''}`}>
          <Text className={`flex-1 font-atkinson text-[22px] truncate ${top + place === selected ? 'text-ink' : top + place === chosen ? 'text-copper' : 'text-light'}`}>
            {label}
          </Text>
          <Text className={`font-atkinson text-[19px] ${top + place === selected ? 'text-ink' : 'text-light/[.72]'}`}>{detail}</Text>
        </View>
      ))}
    </Panel>
  );
}
