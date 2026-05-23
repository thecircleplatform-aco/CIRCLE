import { ArrowLeft } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { AccountCenterSnapshot } from '../../lib/accountCenterApi';

type ToggleKey = keyof AccountCenterSnapshot['notifications'];

type Props = {
  onBack: () => void;
  value: AccountCenterSnapshot['notifications'];
  savingKey: ToggleKey | null;
  onToggle: (key: ToggleKey, enabled: boolean) => void;
};

function ToggleRow({
  label,
  hint,
  enabled,
  disabled,
  onValueChange,
  rowStyle,
  labelColor,
  hintColor,
  accent,
  switchThumbOn,
}: {
  label: string;
  hint: string;
  enabled: boolean;
  disabled: boolean;
  onValueChange: (v: boolean) => void;
  rowStyle: object;
  labelColor: string;
  hintColor: string;
  accent: string;
  switchThumbOn: string;
}) {
  return (
    <View style={rowStyle}>
      <View style={styles.rowBody}>
        <Text style={[styles.rowLabel, { color: labelColor }]}>{label}</Text>
        <Text style={[styles.rowHint, { color: hintColor }]}>{hint}</Text>
      </View>
      <Switch
        value={enabled}
        onValueChange={onValueChange}
        disabled={disabled}
        thumbColor={enabled ? switchThumbOn : '#f8fafc'}
        trackColor={{ false: '#cbd5e1', true: accent }}
      />
    </View>
  );
}

export default function NotificationsScreen({ onBack, value, savingKey, onToggle }: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  const switchThumbOn = dark ? '#e0f2fe' : '#f0f9ff';
  const rowStyle = [
    styles.row,
    { borderColor: theme.border, backgroundColor: theme.surface2 },
  ];
  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Notifications</Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <ToggleRow
          label="Messages"
          hint="New messages and DM activity."
          enabled={value.messages}
          disabled={savingKey === 'messages'}
          rowStyle={rowStyle}
          labelColor={theme.text}
          hintColor={theme.textMuted}
          accent={theme.accent}
          switchThumbOn={switchThumbOn}
          onValueChange={(v) => onToggle('messages', v)}
        />
        <ToggleRow
          label="Circle activity"
          hint="Posts, joins, and activity inside circles."
          enabled={value.circleActivity}
          disabled={savingKey === 'circleActivity'}
          rowStyle={rowStyle}
          labelColor={theme.text}
          hintColor={theme.textMuted}
          accent={theme.accent}
          switchThumbOn={switchThumbOn}
          onValueChange={(v) => onToggle('circleActivity', v)}
        />
        <ToggleRow
          label="Voice room reminders"
          hint="Live room starts and scheduled reminders."
          enabled={value.voiceRoomReminders}
          disabled={savingKey === 'voiceRoomReminders'}
          rowStyle={rowStyle}
          labelColor={theme.text}
          hintColor={theme.textMuted}
          accent={theme.accent}
          switchThumbOn={switchThumbOn}
          onValueChange={(v) => onToggle('voiceRoomReminders', v)}
        />
        <ToggleRow
          label="Mentions"
          hint="Mentions and replies with your name."
          enabled={value.mentions}
          disabled={savingKey === 'mentions'}
          rowStyle={rowStyle}
          labelColor={theme.text}
          hintColor={theme.textMuted}
          accent={theme.accent}
          switchThumbOn={switchThumbOn}
          onValueChange={(v) => onToggle('mentions', v)}
        />
        <ToggleRow
          label="Email notifications"
          hint="Important account and activity emails."
          enabled={value.emailNotifications}
          disabled={savingKey === 'emailNotifications'}
          rowStyle={rowStyle}
          labelColor={theme.text}
          hintColor={theme.textMuted}
          accent={theme.accent}
          switchThumbOn={switchThumbOn}
          onValueChange={(v) => onToggle('emailNotifications', v)}
        />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    paddingVertical: 8,
    paddingHorizontal: 8,
  },
  iconBtn: { padding: 10, borderRadius: 8 },
  title: { flex: 1, textAlign: 'center', fontWeight: '900', fontSize: 17 },
  spacer: { width: 42 },
  content: { padding: 16, gap: 10, paddingBottom: 40 },
  row: {
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  rowBody: { flex: 1, minWidth: 0 },
  rowLabel: { fontWeight: '700', fontSize: 14 },
  rowHint: { marginTop: 3, fontWeight: '500', fontSize: 12 },
});
