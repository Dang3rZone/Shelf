// How the pages look, the same in every book.
import {useState} from 'react';
import {Text, tw, useController, View} from '@ps5-react/core';
import {Panel} from './panel.jsx';
import {load, save} from './state.js';

// 1716x960 on a screen 1920 wide, or two of 846 with 24 between them.
export const PAGE = tw`w-[1144px] h-[640px]`;
const HALF = tw`w-[564px] h-[640px]`;

const SIZES = [44, 52, 60, 72]; // on a page 960 high
const SMALLER = 0.65; // the text when there are two
const MARGINS = [0.75, 1.5, 4]; // in the size of the text
const COLOURS = [
  {paper: 0xEAE4D9, ink: 0x1F1B17, link: 0x9A5520},
  {paper: 0xDFC9A0, ink: 0x33220F, link: 0x8A4512},
  {paper: 0x1B1D1F, ink: 0xD9D4CA, link: 0xC8793A},
];

const OPTIONS = [
  {name: 'Text', key: 'size', choices: ['Small', 'Normal', 'Large', 'Largest']},
  {name: 'Font', key: 'font', choices: ['Serif', 'Sans']},
  {name: 'Margins', key: 'margins', choices: ['Narrow', 'Normal', 'Wide']},
  {name: 'Colours', key: 'colours', choices: ['Light', 'Sepia', 'Dark']},
  {name: 'Pages', key: 'pages', choices: ['One', 'Two']},
];

/** The choices, a number for each of OPTIONS, and how to change some of them. */
export function useLook() {
  const [look, setLook] = useState(() => ({size: 1, font: 0, margins: 1, colours: 0, pages: 0, ...load('look')}));
  return [look, change => {
    save('look', {...look, ...change});
    setLook({...look, ...change});
  }];
}

/** The look as book.open wants it. */
export const pageOf = ({size, font, margins, colours, pages}) => ({
  ...pages ? HALF : PAGE, em: PAGE.height * SIZES[size] / 960 * (pages ? SMALLER : 1),
  margin: MARGINS[margins], sans: font, ...COLOURS[colours],
});

/** Up and down choose a line, left and right change it, and the page next to it follows. */
export function Look({look, onePage, onChange, onClose}) {
  const options = OPTIONS.filter(({key}) => !onePage || key !== 'pages');
  const [selected, setSelected] = useState(0);
  const {key, choices} = options[selected];

  useController(action => {
    const row = {up: -1, down: 1}[action], step = {left: -1, right: 1}[action];
    if (row) setSelected(Math.max(Math.min(selected + row, options.length - 1), 0));
    if (step && choices[look[key] + step]) onChange({[key]: look[key] + step});
  });

  return (
    <Panel titles={['Pages']} onClose={onClose}>
      {options.map(({name, key, choices}, index) => {
        const colour = index === selected ? 'text-ink' : 'text-light';
        return (
          <View key={key} className={`flex-row items-center h-[52px] px-4 ${index === selected ? 'bg-light' : ''}`}>
            <Text className={`flex-1 font-atkinson text-[22px] ${colour}`}>{name}</Text>
            <Text className={`font-atkinson text-[22px] ${colour}`}>
              {`${look[key] ? '<  ' : ''}${choices[look[key]]}${choices[look[key] + 1] ? '  >' : ''}`}
            </Text>
          </View>
        );
      })}
    </Panel>
  );
}
