import {Text, View} from '@ps5-react/core';
import {Panel} from './panel.jsx';

const Line = ({children}) => <Text className="font-atkinson text-[22px] text-light/[.72]">{children}</Text>;

export const About = ({onClose}) => (
  <Panel title="Shelf" onClose={onClose}>
    <View className="gap-4">
      <Text className="font-literata text-3xl text-copper">Made by Dang3rZone</Text>
      <Line>If you like the app, give it a star on GitHub:</Line>
      <Text className="font-atkinson text-[22px] text-light">github.com/Dang3rZone/Shelf</Text>
      <Line>It stands on MuPDF by Artifex Software, FFmpeg, and PS5 React, created by half144 and PS5 React contributors. The fonts are Literata and Atkinson Hyperlegible.</Line>
      <Line>Shelf is free software under the AGPL-3.0. Its code is at the same address, and every license is in the app's notices folder.</Line>
    </View>
  </Panel>
);
