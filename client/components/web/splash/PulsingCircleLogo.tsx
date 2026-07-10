import React from 'react';
import { StyleSheet, View } from 'react-native';

import CircleLogo from '../../CircleLogo';
import { brand } from '../../../src/shared/theme/tokens';
import LogoInnerMist from './LogoInnerMist';
import type { PulsingCircleLogoMode } from './logoMistTypes';

export type { PulsingCircleLogoMode };

type Props = {
  size?: number;
  /** Ring stroke; defaults to brand blue. */
  stroke?: string;
  mode?: PulsingCircleLogoMode;
};

/** Circle ring with animated mist inside — no solid blue fill behind the mark. */
export default function PulsingCircleLogo({
  size = 112,
  stroke = brand.blue,
  mode = 'light',
}: Props) {
  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <View style={styles.mistLayer} pointerEvents="none">
        <LogoInnerMist size={size} mode={mode} />
      </View>
      <View style={styles.ringLayer} pointerEvents="none">
        <CircleLogo size={size} stroke={stroke} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  mistLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  ringLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
});
