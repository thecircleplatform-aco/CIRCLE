import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SCREEN_PAD_H, SETTINGS_CARD_RADIUS } from '../../lib/shellLayout';
import { settingsCardShadow } from './cardShadow';

type Props = {
  title?: string;
  children: React.ReactNode;
  style?: object;
};

export function SettingsSection({ title, children, style }: Props) {
  const { theme } = useShellTheme();
  return (
    <View style={[styles.wrap, style]}>
      {title ? (
        <Text style={[styles.kicker, { color: theme.settingsSectionKicker }]}>{title}</Text>
      ) : null}
      <View
        style={[
          styles.card,
          settingsCardShadow(theme),
          {
            backgroundColor: theme.settingsCardBg,
            borderColor: theme.settingsCardBorder,
          },
        ]}
      >
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: SCREEN_PAD_H,
    marginBottom: 18,
  },
  kicker: {
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 10,
    marginLeft: 4,
  },
  card: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
});
