import React, { useEffect, useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Check } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  trigger: number;
  label?: string;
};

/** Centered step-complete tick — green dot only, no card chrome. */
export function RegisterStepSuccessBurst({ trigger, label }: Props) {
  const { theme } = useShellTheme();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const green = theme.securityPositive ?? '#16a34a';

  const [visible, setVisible] = useState(false);
  const opacity = useSharedValue(0);
  const scale = useSharedValue(0.4);
  const ring = useSharedValue(0);
  const labelOpacity = useSharedValue(0);

  useEffect(() => {
    if (trigger <= 0) return;
    setVisible(true);
    opacity.value = 0;
    scale.value = 0.4;
    ring.value = 0;
    labelOpacity.value = 0;

    opacity.value = withTiming(1, { duration: 100 });
    scale.value = withSequence(
      withSpring(1.12, { damping: 10, stiffness: 320 }),
      withSpring(1, { damping: 14, stiffness: 240 })
    );
    ring.value = withTiming(1, { duration: 480, easing: Easing.out(Easing.cubic) });
    labelOpacity.value = withDelay(100, withTiming(1, { duration: 180 }));

    const hide = () => setVisible(false);
    const t = setTimeout(() => {
      opacity.value = withTiming(0, { duration: 200 }, (finished) => {
        if (finished) runOnJS(hide)();
      });
      labelOpacity.value = withTiming(0, { duration: 160 });
    }, 620);
    return () => clearTimeout(t);
  }, [labelOpacity, opacity, ring, scale, trigger]);

  const burstStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  const ringStyle = useAnimatedStyle(() => ({
    opacity: (1 - ring.value) * 0.5,
    transform: [{ scale: 0.85 + ring.value * 0.9 }],
  }));

  const labelStyle = useAnimatedStyle(() => ({
    opacity: labelOpacity.value,
    transform: [{ translateY: (1 - labelOpacity.value) * 6 }],
  }));

  if (!visible) return null;

  return (
    <View style={styles.host} pointerEvents="none">
      <Animated.View style={[styles.burst, burstStyle]}>
        <View style={styles.tickWrap}>
          <Animated.View style={[styles.ring, { borderColor: green }, ringStyle]} />
          <View style={[styles.dot, { backgroundColor: green }]}>
            <Check color="#fff" size={30} strokeWidth={3.2} />
          </View>
        </View>
        {label ? (
          <Animated.View style={labelStyle}>
            <Text style={styles.label}>{label}</Text>
          </Animated.View>
        ) : null}
      </Animated.View>
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  const green = theme.securityPositive ?? '#16a34a';
  return StyleSheet.create({
    host: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 50,
    },
    burst: {
      alignItems: 'center',
      gap: 14,
    },
    tickWrap: {
      width: 80,
      height: 80,
      alignItems: 'center',
      justifyContent: 'center',
    },
    ring: {
      position: 'absolute',
      width: 80,
      height: 80,
      borderRadius: 40,
      borderWidth: 2,
    },
    dot: {
      width: 60,
      height: 60,
      borderRadius: 30,
      alignItems: 'center',
      justifyContent: 'center',
      shadowColor: green,
      shadowOpacity: 0.45,
      shadowRadius: 16,
      shadowOffset: { width: 0, height: 6 },
      elevation: 10,
    },
    label: {
      fontSize: 15,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.2,
      textAlign: 'center',
    },
  });
}
