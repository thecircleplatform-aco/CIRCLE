import React from 'react';
import { StyleSheet, View } from 'react-native';

type Props = {
  color: string;
  size?: number;
  stroke?: number;
};

/** Decorative corner brackets for QR scanner viewfinders. */
export function QrScanFrame({ color, size = 220, stroke = 4 }: Props) {
  const corner = Math.min(44, Math.round(size * 0.18));
  const cornerStyle = {
    width: corner,
    height: corner,
    borderColor: color,
    borderWidth: 0,
  };
  const edge = { borderWidth: stroke };
  return (
    <View style={[styles.frame, { width: size, height: size }]} pointerEvents="none">
      <View style={[styles.corner, cornerStyle, styles.tl, edge, { borderTopWidth: stroke, borderLeftWidth: stroke }]} />
      <View style={[styles.corner, cornerStyle, styles.tr, edge, { borderTopWidth: stroke, borderRightWidth: stroke }]} />
      <View style={[styles.corner, cornerStyle, styles.bl, edge, { borderBottomWidth: stroke, borderLeftWidth: stroke }]} />
      <View style={[styles.corner, cornerStyle, styles.br, edge, { borderBottomWidth: stroke, borderRightWidth: stroke }]} />
    </View>
  );
}

const styles = StyleSheet.create({
  frame: {
    alignSelf: 'center',
    justifyContent: 'center',
    alignItems: 'center',
  },
  corner: {
    position: 'absolute',
  },
  tl: {
    top: 0,
    left: 0,
    borderTopLeftRadius: 14,
  },
  tr: {
    top: 0,
    right: 0,
    borderTopRightRadius: 14,
  },
  bl: {
    bottom: 0,
    left: 0,
    borderBottomLeftRadius: 14,
  },
  br: {
    bottom: 0,
    right: 0,
    borderBottomRightRadius: 14,
  },
});
