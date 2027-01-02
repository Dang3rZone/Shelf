import {useEffect, useMemo, useState} from 'react';
import {AppRegistry, BackHandler, Text, View} from '@ps5-react/core';
import {Book} from './book.jsx';
import {useBooks} from './library.js';
import {pairUp} from './pair.js';
import {rememberOpened} from './places.js';
import {Room} from './room.jsx';
import {EmptyShelf, Shelf} from './shelf.jsx';
import {load, save} from './state.js';

function App() {
  const [opened, setOpened] = useState(null);
  const [selected, setSelected] = useState(null);
  const [apart, setApart] = useState(() => load('apart', [])); // the ebooks that don't belong with their audiobook
  const found = useBooks(!opened);
  const books = useMemo(() => found && pairUp(found, apart), [found, apart]);

  // Circle goes back to the shelf, and from there it leaves.
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => {
      if (opened) setOpened(null);
      else BackHandler.exitApp();
      return true;
    });
    return () => listener.remove();
  }, [opened]);

  const open = book => {
    rememberOpened(book);
    setOpened(book);
  };

  const pair = ({pair}) => {
    const next = apart.includes(pair) ? apart.filter(other => other !== pair) : [...apart, pair];
    save('apart', next);
    setApart(next);
  };

  let screen = <Text className="font-atkinson text-2xl text-light">Looking for your books</Text>;
  if (opened) screen = <Book file={opened} />;
  else if (books) screen = books.length ? <Shelf books={books} onSelect={setSelected} onOpen={open} onPair={pair} /> : <EmptyShelf />;

  return (
    <View className="w-screen h-screen items-center justify-center gap-4 bg-room">
      {selected && <Room book={selected} />}
      {screen}
    </View>
  );
}

AppRegistry.registerComponent('shelf', () => App);
