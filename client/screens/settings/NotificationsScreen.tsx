import { Bell } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import SettingsScreenShell from '../../components/settings/SettingsScreenShell';
import { SettingsSection } from '../../components/ui/SettingsSection';
import { SettingsToggleRow } from '../../components/ui/SettingsToggleRow';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { SCREEN_PAD_H } from '../../lib/shellLayout';
import type { AccountCenterSnapshot } from '../../lib/accountCenterApi';

type ToggleKey = keyof AccountCenterSnapshot['notifications'];

type Props = {
  onBack: () => void;
  value: AccountCenterSnapshot['notifications'];
  savingKey: ToggleKey | null;
  onToggle: (key: ToggleKey, enabled: boolean) => void;
};

const TOGGLES: { key: ToggleKey; label: string; hint: string }[] = [
  { key: 'messages', label: 'Messages', hint: 'New messages and DM activity.' },
  { key: 'circleActivity', label: 'Circle activity', hint: 'Posts, joins, and activity inside circles.' },
  { key: 'voiceRoomReminders', label: 'Voice room reminders', hint: 'Live room starts and scheduled reminders.' },
  { key: 'mentions', label: 'Mentions', hint: 'Mentions and replies with your name.' },
  { key: 'emailNotifications', label: 'Email notifications', hint: 'Important account and activity emails.' },
];

export default function NotificationsScreen({ onBack, value, savingKey, onToggle }: Props) {
  const { mode, theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.flex}>
      <StatusBar style={mode === 'dark' ? 'light' : 'dark'} />
      <SettingsScreenShell title={t('pref.notify')} onBack={onBack}>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: Math.max(insets.bottom, 24) }]}
          showsVerticalScrollIndicator={false}
        >
          <SettingsSection>
            {TOGGLES.map((row, index) => (
              <SettingsToggleRow
                key={row.key}
                icon={<Bell size={18} color={theme.accent} strokeWidth={2} />}
                iconBg={theme.accentSoft}
                title={row.label}
                subtitle={row.hint}
                value={value[row.key]}
                onValueChange={(v) => onToggle(row.key, v)}
                disabled={savingKey === row.key}
                isLast={index === TOGGLES.length - 1}
              />
            ))}
          </SettingsSection>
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
});
