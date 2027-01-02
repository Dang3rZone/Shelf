import {useState} from 'react';
import {tw} from '@ps5-react/core';
import {Icon} from './icon.jsx';
import {marksOf, setMarks} from './places.js';

/** What shows that there's a bookmark. */
export const Ribbon = () => <Icon d="M5 0 H19 V24 L12 18 L5 24 Z" size={tw`w-[36px] h-[36px]`} fill="#C8793A" />;

const order = ({at, progress}) => at ?? progress; // all of a book have a second, or none

/**
 * The bookmarks of a book, as `marks` and as a list for Choices: the first line marks `here()`, {label, progress, ...},
 * Cross goes to one with `go` and Square removes it. `detail` says where one is.
 */
export function useMarks(book, {here, detail, go}) {
  const [marks, show] = useState(marksOf(book));
  const change = marks => {
    setMarks(book, marks);
    show(marks);
  };

  return {
    marks, name: 'Bookmarks', chosen: 0,
    choices: [{label: 'Mark this place'}, ...marks.map(mark => ({label: mark.label, detail: detail(mark)}))],
    pick: index => index ? go(marks[index - 1]) : change([...marks, here()].sort((a, b) => order(a) - order(b))),
    remove: index => index && change(marks.filter((_, other) => other !== index - 1)),
  };
}
