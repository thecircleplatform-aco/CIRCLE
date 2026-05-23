import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionEaseOut, motionMs } from '../../lib/appMotion';
import { navSelectionHaptic } from '../../lib/haptics';

type Props = {
  label: string;
  isActive: boolean;
  onPress: () => void;
  icon: React.ReactNode;
  badgeCount?: number;
  dot?: boolean;
  /** Bottom bar: icons only. Sidebar keeps labels. */
  showLabel?: boolean;
};

/** Bottom nav tab: muted icon by default; accent when selected (no pill, label, or glow). */
export default function NavTabItem({
  label,
  isActive,
  onPress,
  icon,
  badgeCount,
  dot,
  showLabel = false,
}: Props) {
  const { theme } = useShellTheme();
  const animateLabel = showLabel && Platform.OS !== 'android';
  const labelOpacity = useSharedValue(isActive ? 1 : 0.72);

  useEffect(() => {
    if (!animateLabel) return;
    labelOpacity.value = withTiming(isActive ? 1 : 0.72, {
      duration: motionMs.micro,
      easing: motionEaseOut,
    });
  }, [animateLabel, isActive, labelOpacity]);

  const labelAnim = useAnimatedStyle(() => ({
    opacity: animateLabel ? labelOpacity.value : isActive ? 1 : 0.72,
  }));

  return (
    <Pressable
      onPress={() => {
        navSelectionHaptic();
        onPress();
      }}
      style={[styles.hit, !showLabel && styles.hitIconOnly]}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: isActive }}
    >
      <View style={styles.iconWrap}>
        {icon}
        {badgeCount && badgeCount > 0 ? (
          <View style={[styles.badge, { backgroundColor: theme.unreadBadge }]}>
            <Text style={[styles.badgeText, { color: theme.accentFg }]}>
              {badgeCount > 99 ? '99+' : String(badgeCount)}
            </Text>
          </View>
        ) : null}
        {!badgeCount && dot ? (
          <View style={[styles.dot, { backgroundColor: theme.navLiveDot }]} />
        ) : null}
      </View>
      {showLabel ? (
        animateLabel ? (
          <Animated.Text
            style={[
              styles.label,
              { color: isActive ? theme.accent : theme.navIconMuted },
              labelAnim,
            ]}
          >
            {label}
          </Animated.Text>
        ) : (
          <Text
            style={[
              styles.label,
              { color: isActive ? theme.accent : theme.navIconMuted, opacity: isActive ? 1 : 0.72 },
            ]}
          >
            {label}
          </Text>
        )
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  hit: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 40,
    paddingVertical: 2,
    gap: 2,
  },
  hitIconOnly: {
    minHeight: 44,
    paddingVertical: 8,
    gap: 0,
  },
  iconWrap: {
    position: 'relative',
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.1,
    lineHeight: 12,
    includeFontPadding: false,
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
  },
  badgeText: {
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
  },
});
