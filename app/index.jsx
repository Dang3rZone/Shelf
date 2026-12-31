import {useEffect} from 'react';
import {AppRegistry, BackHandler, Text, View} from '@ps5-react/core';

function App() {
  // Circle leaves Shelf when no screen has taken it.
  useEffect(() => {
    const listener = BackHandler.addEventListener('hardwareBackPress', () => BackHandler.exitApp());
    return () => listener.remove();
  }, []);

  return (
    <View className="w-screen h-screen items-center justify-center gap-4 bg-ink">
      <Text className="font-literata text-8xl text-paper">Shelf</Text>
      <Text className="font-literata text-2xl text-copper">Press Circle to exit</Text>
    </View>
  );
}

AppRegistry.registerComponent('shelf', () => App);
