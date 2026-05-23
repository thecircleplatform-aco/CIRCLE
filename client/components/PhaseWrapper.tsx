import React from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated from 'react-native-reanimated';

import { premiumEnter, premiumExit } from '../lib/premium/motionPresets';
import { nativeAndroidGpuSafe } from '../lib/webVisualSafe';

type Props = {
  children: React.ReactNode;
  visible: boolean;
  /** Stack above other phases when multiple wrappers mount during transitions. */
  elevated?: boolean;
};

export function PhaseWrapper({ children, visible, elevated = false }: Props) {
  if (!visible) return null;

  const style = [StyleSheet.absoluteFill, elevated && { zIndex: 20 }];
  const skipReanimatedLayout =
    Platform.OS === 'android' && (typeof __DEV__ === 'undefined' || __DEV__) && nativeAndroidGpuSafe();

  if (skipReanimatedLayout) {
    return <View style={style}>{children}</View>;
  }

  return (
    <Animated.View entering={premiumEnter.fadeUp} exiting={premiumExit.fade} style={style}>
      {children}
    </Animated.View>
  );
}
