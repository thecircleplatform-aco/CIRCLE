import LottieView from 'lottie-react-native';
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

type Props = {
  variant?: 'pulse' | 'success';
  size?: number;
  loop?: boolean;
  style?: StyleProp<ViewStyle>;
};

const SOURCES = {
  pulse: require('../../assets/lottie/premium-pulse.json'),
  success: require('../../assets/lottie/premium-success.json'),
} as const;

export function LottieState({ variant = 'pulse', size = 56, loop = true, style }: Props) {
  return (
    <LottieView
      source={SOURCES[variant]}
      autoPlay
      loop={loop}
      style={[{ width: size, height: size }, style]}
    />
  );
}
