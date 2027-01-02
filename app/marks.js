import {useState} from 'react';
import {marksOf, setMarks} from './places.js';

/**
 * The bookmarks of a book as a list for Choices: the first line marks `here`, {label, progress, ...}, Cross goes to one
 * with `go` and Square removes it. `detail` says where one is.
 */
export function useMarks(book, {here, detail, go}) {
  const [marks, show] = useState(marksOf(book));
  const change = marks => {
    setMarks(book, marks);
    show(marks);
  };

  return {
    name: 'Bookmarks', chosen: 0,
    choices: [{label: 'Mark this place'}, ...marks.map(mark => ({label: mark.label, detail: detail(mark)}))],
    pick: index => index ? go(marks[index - 1]) : change([...marks, here].sort((a, b) => a.progress - b.progress)),
    remove: index => index && change(marks.filter((_, other) => other !== index - 1)),
  };
}
