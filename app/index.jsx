import {useEffect, useState} from 'react';
import {AppRegistry, BackHandler, Text, View} from '@ps5-react/core';
import {useBooks} from './library.js';
import {rememberOpened} from './places.js';
import {Player} from './player.jsx';
import {Reader} from './reader.jsx';
import {Room} from './room.jsx';
import {EmptyShelf, Shelf} from './shelf.jsx';

function App() {
  const [opened, setOpened] = useState(null);
  const [selected, setSelected] = useState(null);
  const books = useBooks(!opened);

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

  let screen = <Text className="font-atkinson text-2xl text-light">Looking for your books</Text>;
  if (opened) screen = opened.text ? <Reader file={opened} /> : <Player book={opened} />;
  else if (books) screen = books.length ? <Shelf books={books} onSelect={setSelected} onOpen={open} /> : <EmptyShelf />;

  return (
    <View className="w-screen h-screen items-center justify-center gap-4 bg-room">
      {selected && <Room book={selected} />}
      {screen}
    </View>
  );
}

AppRegistry.registerComponent('shelf', () => App);
