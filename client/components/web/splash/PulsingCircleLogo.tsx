import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import CircleLogo from '../../CircleLogo';
import { brand } from '../../../src/shared/theme/tokens';

type Props = {
  size?: number;
  /** Ring stroke; defaults to brand blue. */
  stroke?: string;
};

/** Thin blue ring with calm breathing glow — web + native safe. */
export default function PulsingCircleLogo({ size = 112, stroke = brand.blue }: Props) {
  const scale = useSharedValue(1);
  const glow = useSharedValue(0.45);

  useEffect(() => {
    scale.value = withRepeat(
      withSequence(
        withTiming(1.05, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
    glow.value = withRepeat(
      withSequence(
        withTiming(0.85, { duration: 1400, easing: Easing.inOut(Easing.sin) }),
        withTiming(0.4, { duration: 1400, easing: Easing.inOut(Easing.sin) })
      ),
      -1,
      false
    );
  }, [glow, scale]);

  const ringStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
    opacity: glow.value,
  }));

  const logoStyle = useAnimatedStyle(() => ({
    transform: [{ scale: 0.98 + (scale.value - 1) * 0.6 }],
  }));

  const haloSize = size * 1.45;

  return (
    <View style={[styles.wrap, { width: size, height: size }]}>
      <Animated.View
        style={[
          styles.halo,
          {
            width: haloSize,
            height: haloSize,
            borderRadius: haloSize / 2,
            marginLeft: -(haloSize - size) / 2,
            marginTop: -(haloSize - size) / 2,
          },
          ringStyle,
        ]}
      />
      <Animated.View style={logoStyle}>
        <CircleLogo size={size} stroke={stroke} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  halo: {
    position: 'absolute',
    backgroundColor: brand.blueSoft,
  },
});
