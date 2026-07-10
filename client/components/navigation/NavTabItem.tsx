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
  variant?: 'bottom' | 'sidebar';
  /** Overrides default accessibility label (label prop). */
  accessibilityLabel?: string;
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
  variant = 'bottom',
  accessibilityLabel,
}: Props) {
  const { theme } = useShellTheme();
  const isSidebar = variant === 'sidebar';
  const animateLabel = showLabel && Platform.OS !== 'android';
  const labelOpacity = useSharedValue(isActive ? 1 : 0.72);

  const sidebarActive = isSidebar && isActive;
  const sidebarFg = sidebarActive ? '#6ab3f3' : '#6c7883';
  const sidebarBadgeBg = '#3ea6ec';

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

  const labelColor = isSidebar ? sidebarFg : isActive ? theme.accent : theme.navIconMuted;
  const badgeBg = isSidebar ? sidebarBadgeBg : theme.unreadBadge;
  const badgeFg = isSidebar ? '#ffffff' : theme.accentFg;

  return (
    <Pressable
      onPress={() => {
        navSelectionHaptic();
        onPress();
      }}
      style={({ pressed }) => [
        isSidebar ? styles.hitSidebar : styles.hit,
        !showLabel && !isSidebar && styles.hitIconOnly,
        isSidebar && sidebarActive && styles.hitSidebarActive,
        isSidebar && pressed && !sidebarActive && styles.hitSidebarPressed,
      ]}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ selected: isActive }}
    >
      <View style={[styles.iconWrap, isSidebar && styles.iconWrapSidebar]}>
        {icon}
        {badgeCount && badgeCount > 0 ? (
          <View style={[styles.badge, isSidebar && styles.badgeSidebar, { backgroundColor: badgeBg }]}>
            <Text style={[styles.badgeText, isSidebar && styles.badgeTextSidebar, { color: badgeFg }]}>
              {badgeCount > 99 ? '99+' : String(badgeCount)}
            </Text>
          </View>
        ) : null}
        {!badgeCount && dot ? (
          <View
            style={[
              styles.dot,
              isSidebar && styles.dotSidebar,
              { backgroundColor: isSidebar ? sidebarBadgeBg : theme.navLiveDot },
            ]}
          />
        ) : null}
      </View>
      {showLabel ? (
        animateLabel ? (
          <Animated.Text
            numberOfLines={2}
            style={[
              styles.label,
              isSidebar && styles.labelSidebar,
              { color: labelColor },
              labelAnim,
            ]}
          >
            {label}
          </Animated.Text>
        ) : (
          <Text
            numberOfLines={2}
            style={[
              styles.label,
              isSidebar && styles.labelSidebar,
              {
                color: labelColor,
                opacity: isSidebar ? 1 : isActive ? 1 : 0.72,
              },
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
  hitSidebar: {
    alignItems: 'center',
    justifyContent: 'center',
    width: '100%',
    paddingVertical: 9,
    paddingHorizontal: 2,
    gap: 5,
  },
  hitSidebarActive: {
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  hitSidebarPressed: {
    backgroundColor: 'rgba(255, 255, 255, 0.04)',
  },
  iconWrap: {
    position: 'relative',
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconWrapSidebar: {
    width: 28,
    height: 28,
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    letterSpacing: 0.1,
    lineHeight: 12,
    includeFontPadding: false,
  },
  labelSidebar: {
    fontSize: 9,
    fontWeight: '500',
    letterSpacing: 0,
    lineHeight: 11,
    textAlign: 'center',
    maxWidth: 68,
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
  badgeSidebar: {
    right: -6,
    top: -5,
    minWidth: 15,
    height: 15,
    paddingHorizontal: 3,
  },
  badgeText: {
    fontSize: 9,
    fontWeight: '800',
  },
  badgeTextSidebar: {
    fontSize: 8,
    fontWeight: '700',
  },
  dot: {
    position: 'absolute',
    right: -4,
    top: -4,
    width: 8,
    height: 8,
    borderRadius: 999,
  },
  dotSidebar: {
    right: -2,
    top: -2,
    width: 7,
    height: 7,
  },
});
