import { BadgeCheck } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef } from 'react';
import { Animated, Easing, Platform, StyleSheet, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BlurChrome } from '../ui/BlurChrome';
import { nativeAndroidGpuSafe, webBackdropBlurCss } from '../../lib/webVisualSafe';

type Props = {
  size?: number;
  /** Brand blue for tick fill */
  color?: string;
};

/** Frosted-glass verified badge with tick and soft motion. */
export function CircleVerifiedBadge({ size = 18, color }: Props) {
  const { theme, mode } = useShellTheme();
  const accent = color ?? theme.accent;
  const dark = mode === 'dark';

  const disc = size + 8;
  const outer = size + 12;
  const radius = disc / 2;
  const outerRadius = outer / 2;

  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const glow = useRef(new Animated.Value(0)).current;

  const glass = useMemo(
    () => ({
      bg: dark ? 'rgba(34, 158, 217, 0.28)' : 'rgba(255, 255, 255, 0.72)',
      border: dark ? 'rgba(186, 230, 253, 0.55)' : 'rgba(34, 158, 217, 0.45)',
      inner: dark ? 'rgba(255, 255, 255, 0.08)' : 'rgba(255, 255, 255, 0.55)',
      shimmerA: dark ? 'rgba(186, 230, 253, 0.9)' : accent,
      shimmerB: dark ? 'rgba(34, 158, 217, 0.15)' : 'rgba(34, 158, 217, 0.2)',
      tick: dark ? '#f0f9ff' : '#ffffff',
    }),
    [accent, dark]
  );

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 3200,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1100,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(glow, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
      ])
    );
    spinLoop.start();
    pulseLoop.start();
    glowLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
      glowLoop.stop();
    };
  }, [glow, pulse, spin]);

  const haloRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const tickScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.1] });
  const haloOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.55, 1] });
  const glassOpacity = glow.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] });

  const useBlur = !nativeAndroidGpuSafe();

  return (
    <View
      style={[styles.wrap, { width: outer, height: outer }]}
      accessibilityLabel="Verified circle"
      accessibilityRole="image"
    >
      <Animated.View
        style={[
          styles.shimmerRing,
          {
            width: outer,
            height: outer,
            borderRadius: outerRadius,
            borderTopColor: glass.shimmerA,
            borderRightColor: glass.shimmerB,
            opacity: haloOpacity,
            transform: [{ rotate: haloRotate }],
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale: tickScale }] }}>
        <Animated.View
          style={[
            styles.disc,
            {
              width: disc,
              height: disc,
              borderRadius: radius,
              backgroundColor: useBlur ? glass.bg : glass.bg,
              borderColor: glass.border,
              opacity: glassOpacity,
            },
            Platform.OS === 'web' ? (webBackdropBlurCss(10) as object) : null,
          ]}
        >
          {useBlur ? (
            <BlurChrome
              intensity={dark ? 48 : 64}
              tint={dark ? 'dark' : 'light'}
              style={[StyleSheet.absoluteFillObject, styles.blurClip, { borderRadius: radius }]}
            />
          ) : null}
          <View
            style={[
              styles.innerGloss,
              { borderRadius: radius - 2, backgroundColor: glass.inner },
            ]}
          />
          <View style={styles.tickLayer}>
            <BadgeCheck size={size} color={glass.tick} fill={accent} strokeWidth={2.4} />
          </View>
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  shimmerRing: {
    position: 'absolute',
    borderWidth: 1.5,
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
  },
  disc: {
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#229ED9',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.35,
        shadowRadius: 6,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },
  blurClip: {
    overflow: 'hidden',
  },
  innerGloss: {
    ...StyleSheet.absoluteFillObject,
    margin: 2,
    opacity: 0.85,
  },
  tickLayer: {
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 2,
  },
});
