import React from 'react';
import { ChevronRight } from 'lucide-react-native';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

const ICON_SIZE = 40;
const ICON_RADIUS = ICON_SIZE / 2;

type Props = {
  icon: React.ReactNode;
  iconBg?: string;
  title: string;
  subtitle?: string | null;
  onPress?: () => void;
  disabled?: boolean;
  right?: React.ReactNode;
  isLast?: boolean;
  destructive?: boolean;
};

export function SettingsRow({
  icon,
  iconBg,
  title,
  subtitle,
  onPress,
  disabled,
  right,
  isLast,
  destructive,
}: Props) {
  const { theme } = useShellTheme();
  const titleColor = destructive ? theme.settingsDestructive : theme.text;
  const body = (
    <>
      <View style={[styles.iconCircle, { backgroundColor: iconBg ?? theme.accentSoft }]}>{icon}</View>
      <View style={styles.body}>
        <Text style={[styles.title, { color: titleColor }]} numberOfLines={2}>
          {title}
        </Text>
        {subtitle ? (
          <Text style={[styles.sub, { color: theme.textMuted }]} numberOfLines={3}>
            {subtitle}
          </Text>
        ) : null}
      </View>
      {right}
      {onPress && !right ? <ChevronRight size={18} color={theme.profileChevron} strokeWidth={2} /> : null}
    </>
  );

  if (!onPress) {
    return (
      <View
        style={[
          styles.row,
          !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.borderSubtle },
        ]}
      >
        {body}
      </View>
    );
  }

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [
        styles.row,
        !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: theme.borderSubtle },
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
    minHeight: 58,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  iconCircle: {
    width: ICON_SIZE,
    height: ICON_SIZE,
    borderRadius: ICON_RADIUS,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { flex: 1, minWidth: 0, gap: 3 },
  title: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2 },
  sub: { fontSize: 13, fontWeight: '500', lineHeight: 18 },
});
