import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Check } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  done: boolean;
  active: boolean;
  stepNumber: number;
};

export function RegisterAnimatedStepDot({ done, active, stepNumber }: Props) {
  const { theme } = useShellTheme();
  const tickScale = useSharedValue(done ? 1 : 0);
  const fill = useSharedValue(done ? 1 : 0);
  const pulse = useSharedValue(1);

  useEffect(() => {
    if (done) {
      fill.value = 0;
      tickScale.value = 0;
      fill.value = withTiming(1, { duration: 280, easing: Easing.out(Easing.cubic) });
      tickScale.value = withSequence(
        withSpring(1.25, { damping: 8, stiffness: 260 }),
        withSpring(1, { damping: 14, stiffness: 220 })
      );
      pulse.value = 1;
      return;
    }
    fill.value = withTiming(0, { duration: 180 });
    tickScale.value = withTiming(0, { duration: 120 });
  }, [done, fill, tickScale, pulse]);

  useEffect(() => {
    if (active && !done) {
      pulse.value = withRepeat(
        withSequence(withTiming(1.08, { duration: 900 }), withTiming(1, { duration: 900 })),
        -1,
        false
      );
      return;
    }
    pulse.value = withTiming(1, { duration: 200 });
  }, [active, done, pulse]);

  const ringStyle = useAnimatedStyle(() => {
    const bg = theme.surface;
    const accent = theme.accent;
    return {
      backgroundColor: interpolateColor(fill.value, [0, 1], [bg, accent]),
      borderColor: done
        ? accent
        : active
          ? accent
          : theme.border,
      transform: [{ scale: active && !done ? pulse.value : 1 }],
    };
  });

  const tickStyle = useAnimatedStyle(() => ({
    transform: [{ scale: tickScale.value }],
    opacity: tickScale.value,
  }));

  const numStyle = useAnimatedStyle(() => ({
    opacity: 1 - tickScale.value,
    transform: [{ scale: 1 - tickScale.value * 0.35 }],
  }));

  return (
    <Animated.View style={[styles.dot, ringStyle]}>
      {done ? (
        <Animated.View style={tickStyle}>
          <Check size={13} color={theme.accentFg} strokeWidth={3} />
        </Animated.View>
      ) : (
        <Animated.Text style={[styles.num, { color: active ? theme.accent : theme.textMuted }, numStyle]}>
          {stepNumber}
        </Animated.Text>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  dot: {
    width: 26,
    height: 26,
    borderRadius: 13,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  num: {
    fontSize: 11,
    fontWeight: '800',
  },
});
