import {Text, tw, View} from '@ps5-react/core';
import {Panel} from './panel.jsx';

const {width: SQUARE} = tw`w-[6px]`;
const ROWS = 29, EDGE = 4; // squares, and the empty ones around them that a phone needs

// The rows of each code from top to bottom, a bit for each square.
const GITHUB = '1fd9377f 10536541 1745e55d 17540e5d 17488e5d 10475b41 1fd5557f 16fd00 16e8de4b dbe1371 24c41a6 203c3d1 10e4000c 784b447 15784b47 2ab7f2 1f78071a e25a82e 11c92974 5190c74 cdbbdfc 12dd1f 1fd7975a 1054311a 174979f6 17545ab9 1759c525 104391aa 1fdd23c2';
const COFFEE = '1fc23f7f 104a0941 1750525d 175e085d 175aef5d 1056f041 1fd5557f 11b300 17c96e7c fa41ef1 25e2930 410512a 471080c 1c21d7f1 17faf1bc 1209502 1c57482c 163617f5 144224b4 13b94372 146e19f7 1bdd1f 1fc3eb5c 105d8711 175979f6 1752152f 175d7afe 104ac14a 1fd4fe54';

function Code({rows}) {
  const size = (ROWS + 2 * EDGE) * SQUARE;
  return (
    <View className="bg-light" style={{width: size, height: size}}>
      {rows.split(' ').flatMap((row, y) =>
        [...parseInt(row, 16).toString(2).padStart(ROWS, '0').matchAll(/1+/g)].map(({0: run, index: x}) => (
          <View key={`${x} ${y}`} className="absolute bg-ink" style={{
            left: (x + EDGE) * SQUARE, top: (y + EDGE) * SQUARE, width: run.length * SQUARE, height: SQUARE,
          }} />
        )))}
    </View>
  );
}

const Say = ({children}) => <Text className="font-atkinson text-[22px] text-light">{children}</Text>;

export const About = ({onClose}) => (
  <Panel titles={['Made by Dang3rZone']} onClose={onClose}>
    <View className="gap-8">
      <View className="flex-row gap-6">
        <Code rows={GITHUB} />
        <View className="flex-1 gap-3">
          <Say>If you like the app, give it a star. Want a feature or found a bug? Tell me there too.</Say>
          <Text className="font-atkinson text-[19px] text-copper">github.com/ Dang3rZone/Shelf</Text>
        </View>
      </View>
      <View className="flex-row gap-6">
        <Code rows={COFFEE} />
        <View className="flex-1 gap-3">
          <Say>You can also buy me a coffee.</Say>
          <Text className="font-atkinson text-[19px] text-copper">buymeacoffee.com/ dang3rzone</Text>
        </View>
      </View>
    </View>
  </Panel>
);
