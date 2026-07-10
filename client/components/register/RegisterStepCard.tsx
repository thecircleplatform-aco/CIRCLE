import React from 'react';
import { Platform, StyleSheet, View, type ViewProps } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';

type Props = ViewProps & {
  children: React.ReactNode;
};

/** Elevated step container with accent border glow on web/desktop. */
export function RegisterStepCard({ children, style, ...rest }: Props) {
  const { theme } = useShellTheme();
  const styles = makeStyles(theme);
  return (
    <View style={[styles.card, style]} {...rest}>
      <View style={styles.accentBar} />
      {children}
    </View>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    card: {
      width: '100%',
      backgroundColor: theme.surface,
      borderRadius: 16,
      borderWidth: 1,
      borderColor: theme.border,
      overflow: 'hidden',
      ...Platform.select({
        ios: {
          shadowColor: '#0f172a',
          shadowOffset: { width: 0, height: 8 },
          shadowOpacity: 0.08,
          shadowRadius: 20,
        },
        android: { elevation: 6 },
        web: {
          boxShadow: '0 12px 40px rgba(15, 23, 42, 0.08)',
        },
      }),
    },
    accentBar: {
      height: 3,
      backgroundColor: theme.accent,
      opacity: 0.85,
    },
  });
}
