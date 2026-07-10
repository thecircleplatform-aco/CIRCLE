import React from 'react';
import { StyleSheet, useColorScheme } from 'react-native';
import Animated, { FadeIn, FadeOut } from 'react-native-reanimated';

import CircleBootSplash from './CircleBootSplash';

/** Branded launch overlay after the native splash hides (release builds). */
export default function AppBootOverlay() {
  const scheme = useColorScheme();
  const mode = scheme === 'light' ? 'light' : 'dark';

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(280)}
      style={styles.wrap}
      pointerEvents="auto"
    >
      <CircleBootSplash mode={mode} showVersion showProgress={false} />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 9999,
  },
});
