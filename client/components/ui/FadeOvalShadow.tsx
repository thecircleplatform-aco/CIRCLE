import React, { useId } from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import type { ShellTheme } from '../../lib/shellTheme';

/** Fading oval ground shadow (radial gradient). */
export default function FadeOvalShadow({
  width,
  height,
  color,
  style,
}: {
  width: number;
  height: number;
  color: string;
  style?: StyleProp<ViewStyle>;
}) {
  const gradId = useId().replace(/:/g, '');
  return (
    <Svg width={width} height={height} style={style} pointerEvents="none">
      <Defs>
        <RadialGradient id={gradId} cx="50%" cy="50%" rx="50%" ry="50%">
          <Stop offset="0%" stopColor={color} stopOpacity={0.38} />
          <Stop offset="42%" stopColor={color} stopOpacity={0.14} />
          <Stop offset="72%" stopColor={color} stopOpacity={0.05} />
          <Stop offset="100%" stopColor={color} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={width / 2} cy={height / 2} rx={width / 2} ry={height / 2} fill={`url(#${gradId})`} />
    </Svg>
  );
}

export function fadeOvalGroundColor(theme: Pick<ShellTheme, 'mode'>): string {
  return theme.mode === 'dark' ? '#000000' : '#0f172a';
}
