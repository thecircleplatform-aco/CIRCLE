import { ArrowLeft } from 'lucide-react-native';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';

type Props = {
  onBack: () => void;
  email: string | null;
  onChangeEmail: (next: string) => Promise<void>;
  onChangePassword: (currentPassword: string, nextPassword: string) => Promise<void>;
};

export default function AccountCenterScreen({
  onBack,
  email,
  onChangeEmail,
  onChangePassword,
}: Props) {
  const { mode, theme } = useShellTheme();
  const dark = mode === 'dark';
  const [nextEmail, setNextEmail] = useState(email || '');
  const [currentPassword, setCurrentPassword] = useState('');
  const [nextPassword, setNextPassword] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const run = async (key: string, task: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try {
      await task();
      Alert.alert('Account Center', 'Saved successfully.');
    } catch (e) {
      Alert.alert('Account Center', e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(null);
    }
  };

  const cardStyle = [styles.card, { borderColor: theme.border, backgroundColor: theme.surface2 }];
  const inputStyle = [
    styles.input,
    {
      borderColor: theme.inputBorder,
      backgroundColor: theme.inputBg,
      color: theme.text,
    },
  ];

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(mode) }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderBottomColor: theme.border }]}>
        <Pressable style={({ pressed }) => [styles.iconBtn, pressed && { opacity: 0.7 }]} onPress={onBack}>
          <ArrowLeft size={22} color={theme.icon} />
        </Pressable>
        <Text style={[styles.title, { color: theme.text }]}>Account Center</Text>
        <View style={styles.spacer} />
      </View>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={cardStyle}>
          <Text style={[styles.blockTitle, { color: theme.text }]}>Change email</Text>
          <TextInput
            value={nextEmail}
            onChangeText={setNextEmail}
            style={inputStyle}
            placeholder="new@email.com"
            placeholderTextColor={theme.placeholder}
            autoCapitalize="none"
            keyboardType="email-address"
          />
          <Pressable
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: theme.accent },
              (pressed || busy === 'email') && { opacity: 0.85 },
            ]}
            onPress={() => run('email', async () => onChangeEmail(nextEmail.trim()))}
          >
            <Text style={[styles.primaryText, { color: theme.accentFg }]}>
              {busy === 'email' ? 'Saving...' : 'Save email'}
            </Text>
          </Pressable>
        </View>

        <View style={cardStyle}>
          <Text style={[styles.blockTitle, { color: theme.text }]}>Change password</Text>
          <TextInput
            value={currentPassword}
            onChangeText={setCurrentPassword}
            style={inputStyle}
            placeholder="Current password"
            placeholderTextColor={theme.placeholder}
            secureTextEntry
          />
          <TextInput
            value={nextPassword}
            onChangeText={setNextPassword}
            style={inputStyle}
            placeholder="New password (min 8)"
            placeholderTextColor={theme.placeholder}
            secureTextEntry
          />
          <Pressable
            style={({ pressed }) => [
              styles.primaryBtn,
              { backgroundColor: theme.accent },
              (pressed || busy === 'password') && { opacity: 0.85 },
            ]}
            onPress={() =>
              run('password', async () => {
                await onChangePassword(currentPassword, nextPassword);
                setCurrentPassword('');
                setNextPassword('');
              })
            }
          >
            <Text style={[styles.primaryText, { color: theme.accentFg }]}>
              {busy === 'password' ? 'Saving...' : 'Update password'}
            </Text>
          </Pressable>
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
  content: { padding: 16, gap: 12, paddingBottom: 42 },
  card: {
    borderRadius: 8,
    borderWidth: 1,
    padding: 12,
    gap: 8,
  },
  blockTitle: { fontWeight: '800', fontSize: 14 },
  input: {
    borderWidth: 1,
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontWeight: '600',
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
      default: null,
    }),
  },
  primaryBtn: {
    borderRadius: 8,
    alignItems: 'center',
    paddingVertical: 12,
  },
  primaryText: { fontWeight: '800' },
});
