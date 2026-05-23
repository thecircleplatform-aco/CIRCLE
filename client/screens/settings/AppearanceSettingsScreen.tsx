import { StatusBar } from 'expo-status-bar';
import { Moon, Palette, Sun } from 'lucide-react-native';
import React from 'react';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SettingsScreenShell from '../../components/settings/SettingsScreenShell';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SCREEN_PAD_H } from '../../lib/shellLayout';

type Props = {
  onBack: () => void;
};

export default function AppearanceSettingsScreen({ onBack }: Props) {
  const { mode, theme, toggleTheme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const isDark = mode === 'dark';

  return (
    <View style={styles.flex}>
      <StatusBar style={isDark ? 'light' : 'dark'} />
      <SettingsScreenShell title={t('settings.appearance')} onBack={onBack}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]}
          showsVerticalScrollIndicator={false}
        >
          <Text style={[styles.intro, { color: theme.textMuted }]}>{t('profile.themeSub')}</Text>
          <View
            style={[
              styles.card,
              {
                backgroundColor: theme.surface,
                borderColor: theme.mode === 'dark' ? theme.borderSubtle : 'transparent',
              },
            ]}
          >
            <View style={styles.row}>
              <View style={[styles.iconWrap, { backgroundColor: '#fefce8' }]}>
                <Palette size={20} color="#ca8a04" strokeWidth={2.2} />
              </View>
              <View style={styles.rowText}>
                <Text style={[styles.rowTitle, { color: theme.text }]}>{t('profile.theme')}</Text>
                <Text style={[styles.rowSub, { color: theme.textMuted }]}>
                  {isDark ? t('profile.themeDark') : t('profile.themeLight')}
                </Text>
              </View>
              <Switch
                value={isDark}
                onValueChange={toggleTheme}
                thumbColor={isDark ? '#e0f2fe' : '#f8fafc'}
                trackColor={{ false: '#cbd5e1', true: theme.accent }}
                accessibilityLabel={t('profile.theme')}
              />
            </View>
            <View style={[styles.hintRow, { borderTopColor: theme.borderSubtle }]}>
              {isDark ? (
                <Moon size={16} color={theme.textMuted} strokeWidth={2} />
              ) : (
                <Sun size={16} color="#d97706" strokeWidth={2} />
              )}
              <Text style={[styles.hint, { color: theme.textMuted }]}>
                {t('settings.appearanceThemeHint')}
              </Text>
            </View>
          </View>
        </ScrollView>
      </SettingsScreenShell>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: {
    paddingTop: 12,
    paddingHorizontal: SCREEN_PAD_H,
  },
  intro: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    marginBottom: 12,
  },
  card: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 14,
    gap: 12,
  },
  iconWrap: {
    width: 40,
    height: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowText: { flex: 1, minWidth: 0 },
  rowTitle: { fontSize: 16, fontWeight: '700' },
  rowSub: { marginTop: 3, fontSize: 13, fontWeight: '500' },
  hintRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  hint: {
    flex: 1,
    fontSize: 12,
    lineHeight: 17,
    fontWeight: '500',
  },
});
