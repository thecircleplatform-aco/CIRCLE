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

import type { ShellMode } from '../../../lib/shellTheme';
import { brand } from '../../../src/shared/theme/tokens';

type Props = {
  colorMode?: ShellMode;
};

/** Soft drifting ambient orbs behind splash content. */
export default function AmbientBackground({ colorMode = 'dark' }: Props) {
  const driftA = useSharedValue(0);
  const driftB = useSharedValue(0);
  const isDark = colorMode === 'dark';

  useEffect(() => {
    driftA.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 7000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 7000, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
    driftB.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 9000, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: 9000, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, [driftA, driftB]);

  const orbA = useAnimatedStyle(() => ({
    transform: [
      { translateX: driftA.value * 18 },
      { translateY: driftA.value * 12 },
      { scale: 0.96 + driftA.value * 0.08 },
    ],
    opacity: 0.28 + driftA.value * 0.12,
  }));

  const orbB = useAnimatedStyle(() => ({
    transform: [
      { translateX: -driftB.value * 14 },
      { translateY: -driftB.value * 10 },
      { scale: 1.02 - driftB.value * 0.06 },
    ],
    opacity: 0.2 + driftB.value * 0.1,
  }));

  const gradientStops = isDark
    ? 'linear-gradient(165deg, #020617 0%, #0a1628 48%, #0f172a 100%), radial-gradient(ellipse 90% 60% at 50% -15%, rgba(34,158,217,0.2), transparent 55%)'
    : 'linear-gradient(165deg, #ffffff 0%, #ffffff 48%, #ffffff 100%), radial-gradient(ellipse 90% 60% at 50% -15%, rgba(34,158,217,0.08), transparent 55%)';

  const baseGradient =
    Platform.OS === 'web'
      ? ({
          // @ts-expect-error RN web CSS gradient
          backgroundImage: gradientStops,
        } as object)
      : { backgroundColor: isDark ? brand.splashMid : '#f1f5f9' };

  const baseBg = isDark ? brand.splashTop : '#ffffff';
  const orbSoft = isDark ? brand.blueSoft : 'rgba(34, 158, 217, 0.14)';
  const orbDeep = isDark ? 'rgba(15, 118, 178, 0.14)' : 'rgba(34, 158, 217, 0.08)';

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <View style={[StyleSheet.absoluteFill, baseGradient, { backgroundColor: baseBg }]} />
      <Animated.View style={[styles.orb, styles.orbTopLeft, { backgroundColor: orbSoft }, orbA]} />
      <Animated.View style={[styles.orb, styles.orbBottomRight, { backgroundColor: orbDeep }, orbB]} />
    </View>
  );
}

const styles = StyleSheet.create({
  orb: {
    position: 'absolute',
    borderRadius: 9999,
  },
  orbTopLeft: {
    width: '58%',
    aspectRatio: 1,
    top: '-18%',
    left: '-14%',
  },
  orbBottomRight: {
    width: '48%',
    aspectRatio: 1,
    bottom: '-10%',
    right: '-10%',
  },
});
