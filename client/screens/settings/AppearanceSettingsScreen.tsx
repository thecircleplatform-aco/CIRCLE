import { StatusBar } from 'expo-status-bar';
import { Monitor, Moon, Palette, Sun } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ScrollView, StyleSheet, Text, View, useColorScheme } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SegmentTabs } from '../../components/SegmentTabs';
import SettingsScreenShell from '../../components/settings/SettingsScreenShell';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme, type ThemePreference } from '../../contexts/ShellThemeContext';
import { SCREEN_PAD_H } from '../../lib/shellLayout';

type Props = {
  onBack: () => void;
};

export default function AppearanceSettingsScreen({ onBack }: Props) {
  const { mode, themePreference, theme, setThemePreference } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const systemScheme = useColorScheme();
  const isDark = mode === 'dark';

  const segmentOptions = useMemo(
    () => [
      { key: 'system' as const, label: t('settings.themeSystem') },
      { key: 'light' as const, label: t('profile.themeLight') },
      { key: 'dark' as const, label: t('profile.themeDark') },
    ],
    [t]
  );

  const subtitle = useMemo(() => {
    if (themePreference === 'system') {
      const resolved =
        (systemScheme ?? mode) === 'dark' ? t('profile.themeDark') : t('profile.themeLight');
      return `${t('settings.themeSystemFollows')} · ${resolved}`;
    }
    return themePreference === 'dark' ? t('profile.themeDark') : t('profile.themeLight');
  }, [mode, systemScheme, t, themePreference]);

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
                <Text style={[styles.rowSub, { color: theme.textMuted }]}>{subtitle}</Text>
              </View>
            </View>

            <View style={styles.segmentWrap}>
              <SegmentTabs
                value={themePreference}
                options={segmentOptions}
                onChange={(next) => setThemePreference(next)}
              />
            </View>

            <View style={[styles.hintRow, { borderTopColor: theme.borderSubtle }]}>
              {themePreference === 'system' ? (
                <Monitor size={16} color={theme.textMuted} strokeWidth={2} />
              ) : isDark ? (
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
    paddingTop: 14,
    paddingBottom: 10,
    gap: 12,
  },
  segmentWrap: {
    paddingHorizontal: 14,
    paddingBottom: 14,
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
