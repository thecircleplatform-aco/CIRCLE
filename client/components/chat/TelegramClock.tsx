import { MotiView } from 'moti';
import React, { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { Easing } from 'react-native-reanimated';

type Props = {
  size?: number;
  color?: string;
  /** Ring thickness; defaults scale with size. */
  strokeWidth?: number;
};

/**
 * Telegram-style "sending" clock: static ring, hands spinning continuously.
 * Pure views + Moti loops — animates identically on web and native.
 */
function TelegramClockInner({ size = 14, color = '#8BAFD0', strokeWidth }: Props) {
  const ring = strokeWidth ?? Math.max(1.25, size * 0.11);
  const handW = Math.max(1.25, size * 0.1);
  const minuteLen = size * 0.32;
  const hourLen = size * 0.22;
  const center = size / 2;

  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.ring,
          {
            width: size,
            height: size,
            borderRadius: center,
            borderWidth: ring,
            borderColor: color,
          },
        ]}
      />
      {/* Minute hand: fast full spin. */}
      <MotiView
        from={{ rotate: '0deg' }}
        animate={{ rotate: '360deg' }}
        transition={{
          type: 'timing',
          duration: 1400,
          easing: Easing.linear,
          loop: true,
          repeatReverse: false,
        }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      >
        <View
          style={{
            position: 'absolute',
            left: center - handW / 2,
            top: center - minuteLen,
            width: handW,
            height: minuteLen,
            borderRadius: handW,
            backgroundColor: color,
          }}
        />
      </MotiView>
      {/* Hour hand: slower spin, like Telegram's pending clock. */}
      <MotiView
        from={{ rotate: '0deg' }}
        animate={{ rotate: '360deg' }}
        transition={{
          type: 'timing',
          duration: 5600,
          easing: Easing.linear,
          loop: true,
          repeatReverse: false,
        }}
        style={StyleSheet.absoluteFillObject}
        pointerEvents="none"
      >
        <View
          style={{
            position: 'absolute',
            left: center - handW / 2,
            top: center - hourLen,
            width: handW,
            height: hourLen,
            borderRadius: handW,
            backgroundColor: color,
          }}
        />
      </MotiView>
    </View>
  );
}

export const TelegramClock = memo(TelegramClockInner);

const styles = StyleSheet.create({
  ring: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
