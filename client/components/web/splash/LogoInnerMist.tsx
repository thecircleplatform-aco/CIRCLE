import React, { useEffect, useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import type { PulsingCircleLogoMode } from './logoMistTypes';

/** Inner disc diameter vs outer logo size (matches ring interior). */
const INNER_DIAMETER_RATIO = 0.73;

const MIST: Record<PulsingCircleLogoMode, { core: string; mid: string }> = {
  light: {
    core: 'rgba(34, 158, 217, 0.055)',
    mid: 'rgba(34, 158, 217, 0.018)',
  },
  dark: {
    core: 'rgba(148, 210, 236, 0.048)',
    mid: 'rgba(56, 189, 248, 0.014)',
  },
};

type Props = {
  size: number;
  mode?: PulsingCircleLogoMode;
};

/** One faint decorative mist inside the ring — not separate blobs. */
export default function LogoInnerMist({ size, mode = 'light' }: Props) {
  const inner = Math.round(size * INNER_DIAMETER_RATIO);
  const gradId = useId().replace(/:/g, '');
  const breathe = useSharedValue(0);
  const colors = MIST[mode];

  useEffect(() => {
    breathe.value = withRepeat(
      withSequence(
        withTiming(1, { duration: 3200, easing: Easing.inOut(Easing.ease) }),
        withTiming(0, { duration: 3200, easing: Easing.inOut(Easing.ease) })
      ),
      -1,
      false
    );
  }, [breathe]);

  const motion = useAnimatedStyle(() => ({
    opacity: 0.18 + breathe.value * 0.22,
    transform: [{ scale: 0.98 + breathe.value * 0.03 }],
  }));

  return (
    <View
      pointerEvents="none"
      style={[
        styles.clip,
        {
          width: inner,
          height: inner,
          borderRadius: inner / 2,
        },
      ]}
    >
      <Animated.View style={[StyleSheet.absoluteFill, motion]}>
        <Svg width={inner} height={inner}>
          <Defs>
            <RadialGradient id={gradId} cx="48%" cy="46%" rx="52%" ry="52%">
              <Stop offset="0%" stopColor={colors.core} stopOpacity={1} />
              <Stop offset="45%" stopColor={colors.mid} stopOpacity={1} />
              <Stop offset="100%" stopColor={colors.mid} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Circle cx={inner / 2} cy={inner / 2} r={inner / 2} fill={`url(#${gradId})`} />
        </Svg>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
});
