import React from 'react';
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
  return (
    <View
      style={[
        styles.root,
        { width, height, borderRadius, opacity, backgroundColor: colors[0] },
        style,
      ]}
    >
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { overflow: 'hidden' },
});
