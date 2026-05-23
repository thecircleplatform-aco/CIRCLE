import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { profileSpace, profileType } from '../../lib/premium/profileTokens';

type Props = {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
  /** Mockup-style grey uppercase vs accent highlight */
  tone?: 'muted' | 'accent';
};

export default function PremiumSectionHeader({
  title,
  actionLabel,
  onAction,
  tone = 'muted',
}: Props) {
  const { theme } = useShellTheme();
  const titleColor = tone === 'accent' ? theme.accent : theme.settingsSectionKicker;
  return (
    <View style={styles.row}>
      <Text style={[styles.title, profileType.kicker, { color: titleColor }]}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.75 }}>
          <Text style={[styles.action, { color: theme.accent }]}>{actionLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: profileSpace.sm,
    marginLeft: 2,
    marginTop: profileSpace.sm,
  },
  title: {},
  action: {
    fontSize: 13,
    fontWeight: '700',
  },
});
