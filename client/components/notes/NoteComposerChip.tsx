import { Check, type LucideIcon } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { Platform, Pressable, StyleSheet, Text } from 'react-native';
import Animated, {
  Extrapolation,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionSpringSelection, motionSpringSnap } from '../../lib/appMotion';
import { radius, spacing } from '../../src/shared/theme/tokens';

type Props = {
  label: string;
  selected: boolean;
  onPress: () => void;
  icon?: LucideIcon;
  emojiAccent?: string;
  compact?: boolean;
  accessibilityLabel?: string;
};

export default function NoteComposerChip({
  label,
  selected,
  onPress,
  icon: Icon,
  emojiAccent,
  compact = false,
  accessibilityLabel,
}: Props) {
  const { theme } = useShellTheme();
  const selection = useSharedValue(selected ? 1 : 0);
  const pressScale = useSharedValue(1);

  useEffect(() => {
    selection.value = withSpring(selected ? 1 : 0, motionSpringSelection);
  }, [selected, selection]);

  const chipAnim = useAnimatedStyle(() => {
    const scale = (1 + 0.04 * selection.value) * pressScale.value;
    return {
      transform: [{ scale }],
      backgroundColor: interpolateColor(
        selection.value,
        [0, 1],
        [theme.dropsChipBg, theme.dropsChipBgActive]
      ),
      borderColor: interpolateColor(
        selection.value,
        [0, 1],
        [theme.dropsChipBorder, theme.dropsChipBorderActive]
      ),
    };
  });

  const labelAnim = useAnimatedStyle(() => ({
    color: interpolateColor(
      selection.value,
      [0, 1],
      [theme.dropsChipText, theme.dropsChipTextActive]
    ),
  }));

  const checkAnim = useAnimatedStyle(() => ({
    opacity: interpolate(selection.value, [0, 0.6, 1], [0, 0, 1], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(selection.value, [0, 1], [0.6, 1], Extrapolation.CLAMP) }],
  }));

  const iconColor = selected ? theme.dropsChipTextActive : theme.dropsChipText;

  return (
    <Animated.View style={[styles.wrap, chipAnim, compact ? styles.wrapCompact : null]}>
      <Pressable
        onPress={onPress}
        onPressIn={() => {
          pressScale.value = withSpring(0.96, motionSpringSnap);
        }}
        onPressOut={() => {
          pressScale.value = withSpring(1, motionSpringSnap);
        }}
        style={styles.pressable}
        accessibilityRole="button"
        accessibilityState={{ selected }}
        accessibilityLabel={accessibilityLabel ?? label}
      >
        {Icon ? (
          <Icon size={compact ? 14 : 16} color={iconColor} strokeWidth={2.2} />
        ) : null}
        <Animated.Text
          style={[styles.label, compact ? styles.labelCompact : null, labelAnim]}
          numberOfLines={1}
        >
          {label}
        </Animated.Text>
        {emojiAccent ? (
          <Text style={[styles.emojiAccent, { opacity: selected ? 0.95 : 0.65 }]}>{emojiAccent}</Text>
        ) : null}
        <Animated.View style={[styles.checkWrap, checkAnim]}>
          <Check size={12} color={theme.dropsChipTextActive} strokeWidth={2.8} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderRadius: radius.full,
    borderWidth: 1,
    marginRight: spacing.sm,
    ...(Platform.OS === 'web'
      ? { boxShadow: '0 1px 2px rgba(15, 23, 42, 0.06)' }
      : {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 1 },
          shadowOpacity: 0.06,
          shadowRadius: 2,
          elevation: 1,
        }),
  },
  wrapCompact: {
    marginRight: spacing.xs,
  },
  pressable: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    maxWidth: 160,
  },
  labelCompact: {
    fontSize: 11,
    maxWidth: 140,
  },
  emojiAccent: {
    fontSize: 11,
    lineHeight: 14,
  },
  checkWrap: {
    marginLeft: 2,
  },
});
