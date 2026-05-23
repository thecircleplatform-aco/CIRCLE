import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { MotiView } from 'moti';

type Props = {
  variant?: 'pulse' | 'success';
  size?: number;
  loop?: boolean;
  style?: StyleProp<ViewStyle>;
};

/** Web: Moti pulse (avoids lottie-react-native → dotlottie peer on Metro web). */
export function LottieState({ variant = 'pulse', size = 56, loop = true, style }: Props) {
  const accent = variant === 'success' ? 'rgba(52, 211, 153, 0.45)' : 'rgba(34, 158, 217, 0.35)';
  return (
    <MotiView
      from={{ opacity: 0.35, scale: 0.92 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ type: 'timing', duration: 900, loop: loop ? true : undefined }}
      style={[styles.center, { width: size, height: size }, style]}
    >
      <View
        style={[
          styles.orb,
          {
            width: size * 0.55,
            height: size * 0.55,
            borderRadius: size,
            backgroundColor: accent,
          },
        ]}
      />
    </MotiView>
  );
}

const styles = StyleSheet.create({
  center: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  orb: {},
});
