import {Path, Svg} from '@ps5-react/core';

/** A drawing of `box` by `box` units in `size`, from tw. The framework scales it only by the props, not by the style. */
export const Icon = ({d, box = 24, size, ...paint}) => (
  <Svg viewBox={`0 0 ${box} ${box}`} {...size} style={size}>
    <Path d={d} {...paint} />
  </Svg>
);
