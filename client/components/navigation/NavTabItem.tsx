import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionEaseOut, motionMs, motionSpringSelection } from '../../lib/appMotion';
import { navSelectionHaptic } from '../../lib/haptics';

type Props = {
  label: string;
  isActive: boolean;
  onPress: () => void;
  icon: React.ReactNode;
  badgeCount?: number;
  dot?: boolean;
  /**
   * `hub` = Chats: pill highlight + lift; only this tone should use the filled/slot treatment.
   * `plain` = other tabs: icon + label only (no competing pill behind the icon).
   */
  tabTone?: 'plain' | 'hub';
};

export default function NavTabItem({
  label,
  isActive,
  onPress,
  icon,
  badgeCount,
  dot,
  tabTone = 'plain',
}: Props) {
  const { theme } = useShellTheme();
  const isHub = tabTone === 'hub';
  const lift = useSharedValue(isActive ? 1 : 0);

  useEffect(() => {
    lift.value = withSpring(isActive ? 1 : 0, motionSpringSelection);
  }, [isActive, lift]);

  const iconAnim = useAnimatedStyle(() => {
    if (!isHub) {
      return { transform: [{ translateY: 0 }, { scale: 1 }] };
    }
    return {
      transform: [{ translateY: -2 - 2.5 * lift.value }, { scale: 1 + 0.08 * lift.value }],
    };
  });

  const labelAnim = useAnimatedStyle(() => ({
    opacity: withTiming(isActive ? 1 : isHub ? 0.78 : 0.72, { duration: motionMs.micro, easing: motionEaseOut }),
  }));

  const activeWellAnim = useAnimatedStyle(() => {
    if (!isHub) {
      return { opacity: 0, transform: [{ scale: 0.82 }] };
    }
    return {
      // Keep a visible base highlight for Chats even when inactive.
      opacity: interpolate(lift.value, [0, 1], [0.24, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(lift.value, [0, 1], [0.92, 1], Extrapolation.CLAMP) }],
    };
  });

  const hubIdleWellAnim = useAnimatedStyle(() => {
    if (!isHub) {
      return { opacity: 0 };
    }
    // Subtle ring when Chats is inactive so other tabs (e.g. Rooms) do not look “selected” on Chats.
    return {
      opacity: interpolate(lift.value, [0, 1], [0.55, 0.06], Extrapolation.CLAMP),
    };
  });

  return (
    <Pressable
      onPress={() => {
        navSelectionHaptic();
        onPress();
      }}
      style={[styles.hit, isHub && styles.hitHub]}
    >
      <View style={[styles.iconCluster, isHub && styles.iconClusterHub]}>
        {isHub ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.hubIdleWell,
              {
                backgroundColor: theme.accentSoft,
                borderColor: theme.borderSubtle,
              },
              hubIdleWellAnim,
            ]}
          />
        ) : null}
        {isHub ? (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.activeWell,
              styles.activeWellHub,
              {
                backgroundColor: theme.accent,
                borderColor: theme.accent,
              },
              activeWellAnim,
            ]}
          />
        ) : null}
        <Animated.View style={[styles.iconWrap, isHub && styles.iconWrapHub, iconAnim]}>
          {icon}
          {badgeCount && badgeCount > 0 ? (
            <View style={styles.badge}>
              <Text style={styles.badgeText}>{badgeCount > 99 ? '99+' : String(badgeCount)}</Text>
            </View>
          ) : null}
          {!badgeCount && dot ? <View style={styles.dot} /> : null}
        </Animated.View>
      </View>
      <Animated.Text
        style={[
          styles.label,
          isHub && styles.labelHub,
          { color: theme.navIconMuted },
          isHub && !isActive && { color: theme.accent },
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
    minHeight: 44,
    gap: 1,
  },
  hitHub: {
    minWidth: 74,
  },
  iconCluster: {
    width: 46,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconClusterHub: {
    width: 60,
    height: 44,
  },
  hubIdleWell: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
  },
  activeWell: {
    position: 'absolute',
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  activeWellHub: {
    width: 52,
    height: 52,
    borderRadius: 26,
    borderWidth: 0,
  },
  iconWrap: {
    position: 'relative',
    width: 26,
    height: 26,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapHub: {
    width: 28,
    height: 28,
  },
  label: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.12,
  },
  labelHub: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.1,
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
