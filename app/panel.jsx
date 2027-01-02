import {useEffect, useState} from 'react';
import {BackHandler, Text, tw, useController, View} from '@ps5-react/core';
import {Icon} from './icon.jsx';

const ROWS = 11; // on screen

/** Covers the right side of the screen, with the title number `chosen` lit. Circle closes it. */
export function Panel({titles, chosen = 0, onClose, children}) {
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => listener.remove();
  });

  return (
    <View className="absolute right-0 top-0 bottom-0 w-[560px] px-8 pt-8 bg-room">
      <View className="flex-row gap-8 pb-4">
        {titles.map((title, index) => (
          <Text key={title} className={`font-literata text-3xl ${index === chosen ? 'text-light' : 'text-light/[.28]'}`}>{title}</Text>
        ))}
      </View>
      {children}
    </View>
  );
}

const BUTTONS = {
  triangle: 'M12 4 L21 20 H3 Z',
  square: 'M4 4 H20 V20 H4 Z',
  options: 'M3 6 H21 M3 12 H21 M3 18 H21',
};

/** A button of the controller and what it does. */
export const Button = ({button, children}) => (
  <View className="flex-row items-center gap-3 h-[52px] px-5 rounded-full bg-light/[.28]">
    <Icon d={BUTTONS[button]} size={tw`w-[24px] h-[24px]`} fill="none" stroke="#F2F0EB" strokeWidth={2.5} />
    <Text className="font-atkinson text-[22px] text-light">{children}</Text>
  </View>
);

const SPEEDS = [0.75, 1, 1.25, 1.5, 1.75, 2];

/** The speeds of a book's sound, as a list for Choices. */
export const speedList = (speed, pick) => ({
  name: 'Speed', value: `${speed}x`, chosen: SPEEDS.indexOf(speed), pick: index => pick(SPEEDS[index]),
  choices: SPEEDS.map(speed => ({label: `${speed}x`})),
});

/**
 * Picks one of a list, {name, choices: [{label, detail}], chosen, pick, remove}, and closes. Left and right change between
 * the lists. Square removes a line, in a list that can.
 */
export function Choices({lists, onClose}) {
  const [{at, selected: before}, setPlace] = useState({at: 0, selected: lists[0].chosen});
  const {choices, chosen, pick, remove} = lists[at];
  const last = choices.length - 1, selected = Math.min(before, last);
  const setSelected = selected => setPlace({at, selected});
  const top = Math.max(Math.min(selected - Math.floor(ROWS / 2), last - ROWS + 1), 0);

  useController(action => {
    const moves = {up: -1, down: 1, l1: -ROWS, r1: ROWS};
    if (moves[action]) setSelected(Math.max(Math.min(selected + moves[action], last), 0));
    const other = at + ({left: -1, right: 1}[action] ?? 0);
    if (other !== at && lists[other]) setPlace({at: other, selected: lists[other].chosen});
    if (action === 'square') remove?.(selected);
    if (action === 'confirm') {
      pick(selected);
      onClose();
    }
  });

  return (
    <Panel titles={lists.map(({name}) => name)} chosen={at} onClose={onClose}>
      {choices.slice(top, top + ROWS).map(({label, detail}, place) => (
        <View key={top + place} className={`flex-row items-center h-[52px] px-4 gap-4 ${top + place === selected ? 'bg-light' : ''}`}>
          <Text className={`flex-1 font-atkinson text-[22px] truncate ${top + place === selected ? 'text-ink' : top + place === chosen ? 'text-copper' : 'text-light'}`}>
            {label}
          </Text>
          <Text className={`font-atkinson text-[19px] ${top + place === selected ? 'text-ink' : 'text-light/[.72]'}`}>{detail}</Text>
        </View>
      ))}
      {!!remove && last > 0 && <Text className="font-atkinson text-[19px] text-light/[.72] pt-4">Square: remove a bookmark</Text>}
    </Panel>
  );
}
