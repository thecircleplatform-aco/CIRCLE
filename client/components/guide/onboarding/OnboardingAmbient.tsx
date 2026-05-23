import React, { useEffect } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { brand } from '../../../src/shared/theme/tokens';

/** Soft cinematic backdrop for introduction screens. */
export default function OnboardingAmbient() {
  const pulse = useSharedValue(0);

  useEffect(() => {
    pulse.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 5200, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 5200, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, [pulse]);

  const orbStyle = useAnimatedStyle(() => ({
    opacity: 0.22 + pulse.value * 0.14,
    transform: [{ scale: 0.94 + pulse.value * 0.1 }],
  }));

  const base =
    Platform.OS === 'web'
      ? ({
          // @ts-expect-error RN web gradient
          backgroundImage: `linear-gradient(165deg, ${brand.splashTop} 0%, ${brand.splashMid} 45%, ${brand.splashBottom} 100%)`,
        } as object)
      : { backgroundColor: brand.splashBottom };

  return (
    <View style={[StyleSheet.absoluteFill, base]} pointerEvents="none">
      <Animated.View style={[styles.orbA, orbStyle]} />
      <Animated.View style={[styles.orbB, orbStyle]} />
    </View>
  );
}

const styles = StyleSheet.create({
  orbA: {
    position: 'absolute',
    top: '12%',
    right: '-8%',
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: brand.blueSoft,
  },
  orbB: {
    position: 'absolute',
    bottom: '18%',
    left: '-12%',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(124, 58, 237, 0.18)',
  },
});
