import React, { useEffect } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { brand, radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  lines?: number;
  style?: ViewStyle;
};

/** Shimmer placeholders while routes hydrate on web. */
export default function PageSkeleton({ lines = 4, style }: Props) {
  const opacity = useSharedValue(0.35);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withTiming(0.65, { duration: 700 }), withTiming(0.35, { duration: 700 })),
      -1,
      false
    );
  }, [opacity]);

  const shimmer = useAnimatedStyle(() => ({ opacity: opacity.value }));

  if (Platform.OS !== 'web') return null;

  return (
    <View style={[styles.wrap, style]} accessibilityRole="progressbar">
      {Array.from({ length: lines }).map((_, i) => (
        <Animated.View
          key={i}
          style={[styles.line, shimmer, { width: i === lines - 1 ? '62%' : '100%' }]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    padding: spacing.lg,
    gap: spacing.md,
  },
  line: {
    height: 14,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
  },
});
