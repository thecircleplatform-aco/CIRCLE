import { Platform, StyleSheet } from 'react-native';
import type { ShellTheme } from '../../lib/shellTheme';

export function settingsCardShadow(theme: ShellTheme) {
  if (theme.mode === 'dark') return {};
  return Platform.OS === 'web'
    ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
    : {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.06,
        shadowRadius: 6,
        elevation: 2,
      };
}

export const SHEET_BACKDROP = 'rgba(2, 6, 23, 0.38)';
