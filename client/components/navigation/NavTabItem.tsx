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
      transform: [{ translateY: -2 * lift.value }, { scale: 0.95 + 0.12 * lift.value }],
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
      opacity: interpolate(lift.value, [0, 1], [0, 1], Extrapolation.CLAMP),
      transform: [{ scale: interpolate(lift.value, [0, 1], [0.82, 1], Extrapolation.CLAMP) }],
    };
  });

  const hubIdleWellAnim = useAnimatedStyle(() => {
    if (!isHub) {
      return { opacity: 0 };
    }
    // Subtle ring when Chats is inactive so other tabs (e.g. Rooms) do not look “selected” on Chats.
    return {
      opacity: interpolate(lift.value, [0, 1], [0.28, 0], Extrapolation.CLAMP),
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
  hitHub: {
    minWidth: 72,
  },
  iconCluster: {
    width: 48,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconClusterHub: {
    width: 56,
    height: 40,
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
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  activeWellHub: {
    width: 50,
    height: 50,
    borderRadius: 25,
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
  },
  labelHub: {
    fontSize: 12,
    fontWeight: '800',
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
