import { Check, Star } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

import { VERIFICATION_STAR_TONES, type VerificationStarVariant } from '../../lib/verificationStarTypes';

type Props = {
  variant: VerificationStarVariant;
  size?: number;
  delayMs?: number;
};

/** Pulsing, twinkling star for the verification certificate rows. */
export function AnimatedLegendStar({ variant, size = 22, delayMs = 0 }: Props) {
  const tone = VERIFICATION_STAR_TONES[variant];
  const pulse = useRef(new Animated.Value(0)).current;
  const wiggle = useRef(new Animated.Value(0)).current;
  const shimmer = useRef(new Animated.Value(0)).current;

  const wrap = size + 4;
  const checkSize = Math.max(8, Math.round(size * 0.46));
  const dustSize = Math.max(2, size * 0.14);

  useEffect(() => {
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
    const wiggleLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(wiggle, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: -1, duration: 900, useNativeDriver: true }),
        Animated.timing(wiggle, { toValue: 0, duration: 700, useNativeDriver: true }),
      ])
    );
    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(delayMs),
        Animated.timing(shimmer, { toValue: 1, duration: 700, useNativeDriver: true }),
        Animated.timing(shimmer, { toValue: 0, duration: 900, useNativeDriver: true }),
        Animated.delay(400),
      ])
    );
    const t = setTimeout(() => {
      pulseLoop.start();
      wiggleLoop.start();
      shimmerLoop.start();
    }, delayMs);
    return () => {
      clearTimeout(t);
      pulseLoop.stop();
      wiggleLoop.stop();
      shimmerLoop.stop();
    };
  }, [delayMs, pulse, shimmer, wiggle]);

  const scale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.14] });
  const rotate = wiggle.interpolate({ inputRange: [-1, 0, 1], outputRange: ['-8deg', '0deg', '8deg'] });
  const glowOpacity = shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.2, 0.9] });

  return (
    <View style={{ width: wrap, height: wrap, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.glow,
          {
            width: wrap,
            height: wrap,
            borderRadius: wrap / 2,
            backgroundColor: tone.glow,
            opacity: glowOpacity,
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale }, { rotate }] }}>
        <Star size={size} fill={tone.fill} color={tone.edge} strokeWidth={1.1} />
      </Animated.View>
      <View style={styles.check}>
        <Check color="#ffffff" size={checkSize} strokeWidth={3} />
      </View>
      <Animated.View
        pointerEvents="none"
        style={[
          styles.dust,
          {
            top: 0,
            right: 2,
            opacity: shimmer.interpolate({ inputRange: [0, 1], outputRange: [0.25, 1] }),
            transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1.15] }) }],
          },
        ]}
      >
        <View style={{ width: dustSize, height: dustSize, borderRadius: dustSize, backgroundColor: tone.dust }} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  glow: { position: 'absolute' },
  check: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingTop: 1,
  },
  dust: { position: 'absolute' },
});
