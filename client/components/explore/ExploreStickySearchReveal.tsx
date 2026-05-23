import React, { useEffect } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

import { motionMs, motionSpringSelection } from '../../lib/appMotion';
import { mobileWebCompositorSafe } from '../../lib/webVisualSafe';
import { useShellTheme } from '../../contexts/ShellThemeContext';

const SLOT_MAX_H = 92;
const DIVIDER_H = 1;
const SIMPLE = mobileWebCompositorSafe();

function mergeRevealProgress(fromScroll: number, pinned: number) {
  'worklet';
  return fromScroll > pinned ? fromScroll : pinned;
}

type Props = {
  /** Vertical scroll offset of the main feed. */
  scrollY: SharedValue<number>;
  /** Scroll distance over which the slot fades out (px). */
  collapseDistance?: number;
  /** When true, slot stays fully open (e.g. FAB reopened search). */
  pinned?: boolean;
  /** When false, taps pass through (fully collapsed). */
  interactionEnabled?: boolean;
  children: React.ReactNode;
  showDivider?: boolean;
  style?: StyleProp<ViewStyle>;
};

export default function ExploreStickySearchReveal({
  scrollY,
  collapseDistance = 64,
  pinned = false,
  interactionEnabled = true,
  children,
  showDivider = true,
  style,
}: Props) {
  const { theme } = useShellTheme();
  const pinnedBoost = useSharedValue(pinned ? 1 : 0);

  useEffect(() => {
    if (pinned) {
      pinnedBoost.value = withSpring(1, motionSpringSelection);
    } else {
      pinnedBoost.value = withTiming(0, { duration: motionMs.exit + 80 });
    }
  }, [pinned, pinnedBoost]);

  const slotStyle = useAnimatedStyle(() => {
    const fromScroll = interpolate(
      scrollY.value,
      [0, collapseDistance],
      [1, 0],
      Extrapolation.CLAMP
    );
    const p = mergeRevealProgress(fromScroll, pinnedBoost.value);

    if (SIMPLE) {
      return {
        opacity: p > 0.08 ? 1 : 0,
      };
    }

    return {
      opacity: interpolate(p, [0, 0.35, 1], [0, 0.85, 1], Extrapolation.CLAMP),
      maxHeight: interpolate(p, [0, 1], [0, SLOT_MAX_H], Extrapolation.CLAMP),
      marginTop: interpolate(p, [0, 1], [0, 8], Extrapolation.CLAMP),
      paddingBottom: interpolate(p, [0, 1], [0, 2], Extrapolation.CLAMP),
      transform: [
        { translateY: interpolate(p, [0, 1], [-12, 0], Extrapolation.CLAMP) },
        { scale: interpolate(p, [0, 1], [0.97, 1], Extrapolation.CLAMP) },
      ],
    };
  });

  const innerStyle = useAnimatedStyle(() => {
    if (SIMPLE) return {};

    const fromScroll = interpolate(
      scrollY.value,
      [0, collapseDistance],
      [1, 0],
      Extrapolation.CLAMP
    );
    const p = mergeRevealProgress(fromScroll, pinnedBoost.value);

    return {
      opacity: interpolate(p, [0, 0.2, 1], [0, 1, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(p, [0, 1], [0.98, 1], Extrapolation.CLAMP) }],
    };
  });

  const dividerStyle = useAnimatedStyle(() => {
    const fromScroll = interpolate(
      scrollY.value,
      [0, collapseDistance],
      [1, 0],
      Extrapolation.CLAMP
    );
    const p = mergeRevealProgress(fromScroll, pinnedBoost.value);

    return {
      opacity: interpolate(p, [0, 0.45, 1], [0, 0, 1], Extrapolation.CLAMP),
      height: interpolate(p, [0, 1], [0, DIVIDER_H], Extrapolation.CLAMP),
      marginBottom: interpolate(p, [0, 1], [0, 8], Extrapolation.CLAMP),
    };
  });

  if (SIMPLE) {
    if (!interactionEnabled && !pinned) return null;
    return (
      <View style={[styles.wrapSimple, style]} pointerEvents={interactionEnabled ? 'box-none' : 'none'}>
        {showDivider ? (
          <View style={[styles.divider, { backgroundColor: theme.inputBorder, marginBottom: 8 }]} />
        ) : null}
        <View style={styles.inner}>{children}</View>
      </View>
    );
  }

  return (
    <Animated.View
      style={[styles.wrap, slotStyle, style]}
      pointerEvents={interactionEnabled ? 'box-none' : 'none'}
    >
      {showDivider ? (
        <Animated.View
          style={[styles.divider, dividerStyle, { backgroundColor: theme.inputBorder }]}
        />
      ) : null}
      <Animated.View style={[styles.inner, innerStyle]} pointerEvents="box-none">
        {children}
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%', alignSelf: 'stretch', overflow: 'hidden' },
  wrapSimple: { width: '100%', alignSelf: 'stretch', marginTop: 8 },
  divider: { width: '100%', alignSelf: 'stretch', height: DIVIDER_H },
  inner: { width: '100%' },
});
