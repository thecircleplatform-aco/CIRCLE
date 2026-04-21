import React from 'react';
import Svg, { Circle } from 'react-native-svg';

type Props = {
  size?: number;
  strokeWidth?: number;
};

/** App logo: centered hollow circle with #229ED9 border. */
export default function CircleLogo({ size = 40, strokeWidth = 4 }: Props) {
  const radius = Math.max(0, size / 2 - strokeWidth / 2);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Circle
        cx={size / 2}
        cy={size / 2}
        r={radius}
        fill="none"
        stroke="#229ED9"
        strokeWidth={strokeWidth}
      />
    </Svg>
  );
}
