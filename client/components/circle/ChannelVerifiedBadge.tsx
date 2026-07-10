import { Check, Star } from 'lucide-react-native';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, Platform, Pressable, StyleSheet, View } from 'react-native';

import {
  VERIFICATION_STAR_TONES,
  type VerificationStarVariant,
} from '../../lib/verificationStarTypes';
import { VerificationStarLegendModal } from './VerificationStarLegendModal';

type Props = {
  size?: number;
  variant?: VerificationStarVariant;
  /** Tap to open legend sheet. Default true. */
  interactive?: boolean;
};

/** Official channel star seal — wavy swell on tap, then certificate legend. */
export function ChannelVerifiedBadge({
  size = 14,
  variant = 'company',
  interactive = true,
}: Props) {
  const tone = VERIFICATION_STAR_TONES[variant];
  const shimmer = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;
  const dustA = useRef(new Animated.Value(0)).current;
  const dustB = useRef(new Animated.Value(0)).current;
  const dustC = useRef(new Animated.Value(0)).current;
  const pressRotate = useRef(new Animated.Value(0)).current;
  const [legendOpen, setLegendOpen] = useState(false);
  const openingRef = useRef(false);

  const wrap = size + 2;
  const checkSize = Math.max(7, Math.round(size * 0.46));
  const dustSize = Math.max(1.5, size * 0.13);

  useEffect(() => {
    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(800),
        Animated.timing(shimmer, {
          toValue: 1,
          duration: 1000,
          easing: Easing.inOut(Easing.quad),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, { toValue: 0, duration: 0, useNativeDriver: true }),
        Animated.delay(1500),
      ])
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 1400,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    const dustLoop = (v: Animated.Value, delay: number) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(v, {
            toValue: 1,
            duration: 480,
            easing: Easing.out(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.timing(v, {
            toValue: 0,
            duration: 620,
            easing: Easing.in(Easing.quad),
            useNativeDriver: true,
          }),
          Animated.delay(1000),
        ])
      );
    shimmerLoop.start();
    pulseLoop.start();
    dustLoop(dustA, 0).start();
    dustLoop(dustB, 350).start();
    dustLoop(dustC, 700).start();
    return () => {
      shimmerLoop.stop();
      pulseLoop.stop();
    };
  }, [shimmer, pulse, dustA, dustB, dustC]);

  const resetPressAnim = useCallback(() => {
    pressRotate.setValue(0);
  }, [pressRotate]);

  const handlePress = useCallback(() => {
    if (!interactive || openingRef.current) return;
    openingRef.current = true;
    pressRotate.setValue(0);
    Animated.timing(pressRotate, {
      toValue: 1,
      duration: 480,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start(() => {
      setLegendOpen(true);
      openingRef.current = false;
      resetPressAnim();
    });
  }, [interactive, pressRotate, resetPressAnim]);

  const handleCloseLegend = useCallback(() => {
    setLegendOpen(false);
    resetPressAnim();
  }, [resetPressAnim]);

  const glowOpacity = shimmer.interpolate({
    inputRange: [0, 0.5, 1],
    outputRange: [0, 0.85, 0],
  });
  const idleScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.06] });
  const pressSpin = pressRotate.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });

  const starBody = (
    <>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.goldGlow,
          {
            width: wrap,
            height: wrap,
            borderRadius: wrap / 2,
            backgroundColor: tone.glow,
            opacity: glowOpacity,
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale: idleScale }] }}>
        <Star size={size} fill={tone.fill} color={tone.edge} strokeWidth={1.1} />
      </Animated.View>
      <View style={styles.checkLayer} pointerEvents="none">
        <Check color="#ffffff" size={checkSize} strokeWidth={3.1} />
      </View>
      <Animated.View
        pointerEvents="none"
        style={[styles.dust, { top: 0, left: wrap * 0.38 }, dustStyle(dustA)]}
      >
        <View style={[styles.dustDot, { width: dustSize, height: dustSize, backgroundColor: tone.dust }]} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.dust, { top: wrap * 0.22, right: 0 }, dustStyle(dustB)]}
      >
        <View style={[styles.dustDot, { width: dustSize, height: dustSize, backgroundColor: tone.dust }]} />
      </Animated.View>
      <Animated.View
        pointerEvents="none"
        style={[styles.dust, { bottom: 1, left: 0 }, dustStyle(dustC)]}
      >
        <View style={[styles.dustDot, { width: dustSize, height: dustSize, backgroundColor: tone.dust }]} />
      </Animated.View>
    </>
  );

  const badge = (
    <Animated.View
      style={[
        styles.wrap,
        { width: wrap, height: wrap },
        {
          transform: [{ rotate: pressSpin }],
        },
      ]}
    >
      {starBody}
    </Animated.View>
  );

  return (
    <>
      {interactive ? (
        <Pressable
          onPress={handlePress}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Verification star. Tap to open certificate guide."
        >
          {badge}
        </Pressable>
      ) : (
        <View accessibilityLabel="Verified badge" accessibilityRole="image">
          {badge}
        </View>
      )}
      <VerificationStarLegendModal
        visible={legendOpen}
        activeVariant={variant}
        onClose={handleCloseLegend}
      />
    </>
  );
}

function dustStyle(v: Animated.Value) {
  return {
    opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.2, 1] }),
    transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 1.2] }) }],
  };
}

const styles = StyleSheet.create({
  wrap: {
    flexShrink: 0,
    alignItems: 'center',
    justifyContent: 'center',
    ...Platform.select({
      ios: {
        shadowColor: '#229ED9',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.28,
        shadowRadius: 2,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  goldGlow: {
    position: 'absolute',
  },
  checkLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 1,
  },
  dust: {
    position: 'absolute',
  },
  dustDot: {
    borderRadius: 999,
  },
});
