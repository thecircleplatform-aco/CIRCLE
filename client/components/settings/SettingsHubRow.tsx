import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = {
  icon: React.ReactNode;
  title: string;
  subtitle?: string | null;
  onPress?: () => void;
  disabled?: boolean;
  right?: React.ReactNode;
  isLast?: boolean;
  featured?: boolean;
  destructive?: boolean;
};

/** Flat settings list row (icon + label + chevron), used on the settings hub only. */
export function SettingsHubRow({
  icon,
  title,
  subtitle,
  onPress,
  disabled,
  right,
  isLast,
  featured,
  destructive,
}: Props) {
  const { theme } = useShellTheme();
  const titleColor = destructive ? theme.settingsDestructive : theme.text;
  const body = (
    <>
      <View style={styles.iconSlot}>{icon}</View>
      <View style={styles.body}>
        <Text
          style={[
            featured ? styles.featuredTitle : styles.title,
            { color: titleColor },
          ]}
          numberOfLines={featured ? 2 : 2}
        >
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={featured ? 4 : 2}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && !right ? (
        <ChevronRight size={20} color={theme.profileChevron} strokeWidth={2} />
      ) : null}
    </>
  );

  const rowStyle = [
    styles.row,
    featured && styles.rowFeatured,
    !isLast && {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.borderSubtle,
    },
  ];

  if (!onPress) {
    return <View style={rowStyle}>{body}</View>;
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        ...rowStyle,
        pressed && { backgroundColor: theme.settingsRowPressed },
        disabled && { opacity: 0.5 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={title}
    >
      {body}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    minHeight: 52,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  rowFeatured: {
    alignItems: 'flex-start',
    minHeight: 72,
    paddingVertical: 14,
  },
  iconSlot: {
    width: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 16, fontWeight: '600', letterSpacing: -0.2 },
  featuredTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.25 },
  sub: { fontSize: 13, fontWeight: '400', lineHeight: 18 },
});
