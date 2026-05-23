import { ArrowLeft, ChevronRight } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import type { AccountCenterSnapshot, AudienceValue } from '../../lib/accountCenterApi';

type Props = {
  onBack: () => void;
  value: AccountCenterSnapshot['privacy'];
  savingKey: string | null;
  onChangeAudience: (
    key: 'whoCanMessage' | 'whoCanInvite' | 'profileVisibility',
    value: AudienceValue
  ) => void;
  onChangeReadReceipts: (enabled: boolean) => void;
};

const AUDIENCE_OPTIONS: AudienceValue[] = ['everyone', 'followers', 'nobody'];

function AudienceRow({
  label,
  value,
  onPress,
  rowStyle,
  labelColor,
  valueColor,
  chevronColor,
}: {
  label: string;
  value: AudienceValue;
  onPress: () => void;
  rowStyle: object;
  labelColor: string;
  valueColor: string;
  chevronColor: string;
}) {
  return (
    <Pressable style={rowStyle} onPress={onPress}>
      <View style={styles.rowBody}>
        <Text style={[styles.rowLabel, { color: labelColor }]}>{label}</Text>
        <Text style={[styles.rowValue, { color: valueColor }]}>{value}</Text>
      </View>
      <ChevronRight size={16} color={chevronColor} />
    </Pressable>
  );
}

export default function PrivacySettingsScreen({
  onBack,
  value,
  savingKey,
  onChangeAudience,
  onChangeReadReceipts,
}: Props) {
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
        <Text style={[styles.title, { color: theme.text }]}>Privacy Settings</Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <AudienceRow
          label="Who can message me"
          value={value.whoCanMessage}
          rowStyle={rowStyle}
          labelColor={theme.text}
          valueColor={theme.textSecondary}
          chevronColor={theme.profileChevron}
          onPress={() => {
            const next = AUDIENCE_OPTIONS[(AUDIENCE_OPTIONS.indexOf(value.whoCanMessage) + 1) % 3];
            onChangeAudience('whoCanMessage', next);
          }}
        />
        <AudienceRow
          label="Who can invite me"
          value={value.whoCanInvite}
          rowStyle={rowStyle}
          labelColor={theme.text}
          valueColor={theme.textSecondary}
          chevronColor={theme.profileChevron}
          onPress={() => {
            const next = AUDIENCE_OPTIONS[(AUDIENCE_OPTIONS.indexOf(value.whoCanInvite) + 1) % 3];
            onChangeAudience('whoCanInvite', next);
          }}
        />
        <AudienceRow
          label="Profile visibility"
          value={value.profileVisibility}
          rowStyle={rowStyle}
          labelColor={theme.text}
          valueColor={theme.textSecondary}
          chevronColor={theme.profileChevron}
          onPress={() => {
            const next = AUDIENCE_OPTIONS[(AUDIENCE_OPTIONS.indexOf(value.profileVisibility) + 1) % 3];
            onChangeAudience('profileVisibility', next);
          }}
        />
        <View style={rowStyle}>
          <View style={styles.rowBody}>
            <Text style={[styles.rowLabel, { color: theme.text }]}>Read receipts</Text>
            <Text style={[styles.rowHint, { color: theme.textMuted }]}>Show seen ticks in chats.</Text>
          </View>
          <Switch
            value={value.readReceipts}
            onValueChange={onChangeReadReceipts}
            disabled={savingKey === 'readReceipts'}
            thumbColor={value.readReceipts ? switchThumbOn : '#f8fafc'}
            trackColor={{ false: '#cbd5e1', true: theme.accent }}
          />
        </View>
        <View style={rowStyle}>
          <View style={styles.rowBody}>
            <Text style={[styles.rowLabel, { color: theme.text }]}>Blocked users</Text>
            <Text style={[styles.rowValue, { color: theme.textSecondary }]}>
              {value.blockedUsersCount} blocked
            </Text>
          </View>
        </View>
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
  rowLabel: { fontWeight: '700', fontSize: 14, textTransform: 'none' },
  rowHint: { marginTop: 3, fontWeight: '500', fontSize: 12 },
  rowValue: { marginTop: 3, fontWeight: '700', fontSize: 12, textTransform: 'capitalize' },
});
