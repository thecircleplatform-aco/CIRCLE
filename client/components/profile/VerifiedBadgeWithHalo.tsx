import { BadgeCheck } from 'lucide-react-native';
import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, View } from 'react-native';

/** Match user profile trust ornament greens */
export const VERIFY_GREEN = '#34d399';
export const VERIFY_GREEN_FILL = 'rgba(34, 197, 94, 0.28)';

type Props = {
  /** Lucide icon size (wrap/halo scale with this). */
  iconSize?: number;
};

/**
 * Green verified tick with rotating halo — same visual language as `UserProfileBody` cinematic hero.
 */
export function VerifiedBadgeWithHalo({ iconSize = 18 }: Props) {
  const spin = useRef(new Animated.Value(0)).current;
  const pulse = useRef(new Animated.Value(0)).current;

  const wrap = iconSize + 10;
  const haloSize = iconSize + 8;
  const haloRadius = haloSize / 2;

  useEffect(() => {
    const spinLoop = Animated.loop(
      Animated.timing(spin, {
        toValue: 1,
        duration: 2800,
        easing: Easing.linear,
        useNativeDriver: true,
      })
    );
    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, {
          toValue: 1,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(pulse, {
          toValue: 0,
          duration: 900,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ])
    );
    spinLoop.start();
    pulseLoop.start();
    return () => {
      spinLoop.stop();
      pulseLoop.stop();
    };
  }, [spin, pulse]);

  const haloRotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const tickScale = pulse.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] });

  return (
    <View style={[styles.verifyWrap, { width: wrap, height: wrap }]}>
      <Animated.View
        style={[
          styles.verifyHalo,
          {
            width: haloSize,
            height: haloSize,
            borderRadius: haloRadius,
            transform: [{ rotate: haloRotate }],
          },
        ]}
      />
      <Animated.View style={{ transform: [{ scale: tickScale }] }}>
        <BadgeCheck size={iconSize} color={VERIFY_GREEN} fill={VERIFY_GREEN_FILL} strokeWidth={2.4} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  verifyWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  verifyHalo: {
    position: 'absolute',
    borderWidth: 2,
    borderTopColor: VERIFY_GREEN,
    borderRightColor: 'rgba(52, 211, 153, 0.35)',
    borderBottomColor: 'transparent',
    borderLeftColor: 'transparent',
  },
});
