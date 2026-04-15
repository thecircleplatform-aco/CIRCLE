import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { navSelectionHaptic } from '../../lib/haptics';

type Props = {
  label: string;
  isActive: boolean;
  onPress: () => void;
  icon: React.ReactNode;
  badgeCount?: number;
  dot?: boolean;
};

export default function NavTabItem({ label, isActive, onPress, icon, badgeCount, dot }: Props) {
  const { theme } = useShellTheme();
  const lift = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    lift.value = withSpring(isActive ? 1 : 0, { damping: 16, stiffness: 180 });
  }, [isActive, lift]);

  const iconAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: withTiming(lift.value ? -2 : 0) }, { scale: 0.95 + 0.12 * lift.value }],
  }));

  const labelAnim = useAnimatedStyle(() => ({
    opacity: withTiming(isActive ? 1 : 0.72, { duration: 150 }),
  }));

  return (
    <Pressable
      onPress={() => {
        navSelectionHaptic();
        onPress();
      }}
      style={styles.hit}
    >
      <Animated.View style={[styles.iconWrap, iconAnim]}>
        {icon}
        {badgeCount && badgeCount > 0 ? (
          <View style={styles.badge}>
            <Text style={styles.badgeText}>{badgeCount > 99 ? '99+' : String(badgeCount)}</Text>
          </View>
        ) : null}
        {!badgeCount && dot ? <View style={styles.dot} /> : null}
      </Animated.View>
      <Animated.Text
        style={[
          styles.label,
          { color: theme.navIconMuted },
          isActive && { color: theme.accent },
          labelAnim,
        ]}
      >
        {label}
      </Animated.Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 52,
    gap: 4,
  },
  iconWrap: {
    position: 'relative',
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
  },
  badge: {
    position: 'absolute',
    right: -10,
    top: -8,
    minWidth: 16,
    height: 16,
    paddingHorizontal: 4,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ef4444',
  },
  badgeText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
  },
  dot: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 8,
    height: 8,
    borderRadius: 999,
    backgroundColor: '#22c55e',
  },
});
