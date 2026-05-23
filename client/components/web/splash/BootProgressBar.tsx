import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { brand } from '../../../src/shared/theme/tokens';

type Props = {
  colorMode: 'light' | 'dark';
  width?: number;
};

/** Calm sliding bar — no rotating spinner rings. */
export default function BootProgressBar({ colorMode, width = 120 }: Props) {
  const shift = useSharedValue(0);
  const track = colorMode === 'dark' ? 'rgba(34, 158, 217, 0.18)' : 'rgba(34, 158, 217, 0.12)';

  useEffect(() => {
    shift.value = withRepeat(
      withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.ease) }),
      -1,
      false
    );
  }, [shift]);

  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: -width * 0.55 + shift.value * width * 1.1 }],
  }));

  return (
    <View style={[styles.track, { width, backgroundColor: track }]}>
      <Animated.View style={[styles.fill, { width: width * 0.42, backgroundColor: brand.blue }, fillStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    height: 3,
    borderRadius: 999,
    overflow: 'hidden',
    marginTop: 28,
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
});
