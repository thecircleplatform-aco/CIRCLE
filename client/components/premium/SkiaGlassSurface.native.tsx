import {
  Canvas,
  LinearGradient,
  RoundedRect,
  vec,
} from '@shopify/react-native-skia';
import React, { useMemo } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

type Props = {
  width: number;
  height: number;
  borderRadius?: number;
  colors?: [string, string];
  opacity?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

export function SkiaGlassSurface({
  width,
  height,
  borderRadius = 16,
  colors = ['rgba(255,255,255,0.14)', 'rgba(255,255,255,0.04)'],
  opacity = 1,
  style,
  children,
}: Props) {
  const rect = useMemo(
    () => ({ x: 0, y: 0, width: Math.max(1, width), height: Math.max(1, height) }),
    [width, height]
  );

  if (width < 1 || height < 1) {
    return null;
  }

  return (
    <View style={[{ width, height, borderRadius, overflow: 'hidden', opacity }, style]}>
      <Canvas style={StyleSheet.absoluteFill}>
        <RoundedRect rect={rect} r={borderRadius}>
          <LinearGradient start={vec(0, 0)} end={vec(width, height)} colors={colors} />
        </RoundedRect>
      </Canvas>
      {children}
    </View>
  );
}
