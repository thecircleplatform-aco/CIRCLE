import React, { useState } from 'react';
import {
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { ArrowLeft, Shield } from 'lucide-react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { settingsPageBackground } from '../../components/profile/youPageColors';
import { brand } from '../../src/shared/theme/tokens';
import { useSecureChatStore } from '../../hooks/useSecureChatStore';
import type { AutoLockDuration, ScreenshotPolicy } from '../../lib/secureChat/types';
import { SecureChatPinInput } from '../../components/secureChat/SecureChatPinInput';

type Props = {
  onBack: () => void;
};

export default function SecureChatSettingsScreen({ onBack }: Props) {
  const { theme } = useShellTheme();
  const global = useSecureChatStore((s) => s.global);
  const updateGlobal = useSecureChatStore((s) => s.updateGlobal);
  const setupPin = useSecureChatStore((s) => s.setupPin);
  const setupRecovery = useSecureChatStore((s) => s.setupRecovery);
  const resetSecureChat = useSecureChatStore((s) => s.resetSecureChat);
  const [showPinSetup, setShowPinSetup] = useState(false);
  const [pendingPin, setPendingPin] = useState('');

  const autoOptions: { id: AutoLockDuration; label: string }[] = [
    { id: 'instant', label: 'Instant' },
    { id: '30s', label: '30s' },
    { id: '1m', label: '1 min' },
    { id: '5m', label: '5 min' },
    { id: 'never', label: 'Never' },
  ];

  const screenshotOptions: { id: ScreenshotPolicy; label: string }[] = [
    { id: 'allow', label: 'Allow' },
    { id: 'warn', label: 'Warn' },
    { id: 'block', label: 'Block' },
  ];

  return (
    <View style={[styles.root, { backgroundColor: settingsPageBackground(mode) }]}>
      <View style={styles.topBar}>
        <Pressable onPress={onBack} style={styles.backBtn} hitSlop={12}>
          <ArrowLeft size={22} color={theme.text} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.text }]}>Secure Chat</Text>
        <View style={{ width: 40 }} />
      </View>

      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={[styles.hero, { backgroundColor: 'rgba(34, 158, 217, 0.1)' }]}>
          <Shield size={28} color={brand.blue} strokeWidth={2} />
          <Text style={[styles.heroTitle, { color: theme.text }]}>Privacy & protection</Text>
          <Text style={[styles.heroSub, { color: theme.textMuted }]}>
            Lock chats, hide sensitive conversations, and control how notifications appear.
          </Text>
        </View>

        <SettingSwitch
          theme={theme}
          label="App lock"
          sub="Require unlock when opening Circle"
          value={global.appLockEnabled}
          onChange={(v) => void updateGlobal({ appLockEnabled: v })}
        />
        <SettingSwitch
          theme={theme}
          label="Lock when app minimized"
          value={global.lockOnBackground}
          onChange={(v) => void updateGlobal({ lockOnBackground: v })}
        />
        <SettingSwitch
          theme={theme}
          label="Prefer biometrics"
          value={global.biometricPreferred}
          onChange={(v) => void updateGlobal({ biometricPreferred: v })}
        />
        <SettingSwitch
          theme={theme}
          label="Vault gesture"
          sub="Show hidden chats banner on Chats tab"
          value={global.vaultGestureEnabled}
          onChange={(v) => void updateGlobal({ vaultGestureEnabled: v })}
        />

        <Text style={[styles.section, { color: theme.textMuted }]}>Default auto-lock</Text>
        <View style={styles.chips}>
          {autoOptions.map((o) => (
            <Pressable
              key={o.id}
              style={[
                styles.chip,
                {
                  borderColor: global.appAutoLock === o.id ? brand.blue : theme.inputBorder,
                  backgroundColor:
                    global.appAutoLock === o.id ? 'rgba(34, 158, 217, 0.12)' : theme.inputBg,
                },
              ]}
              onPress={() => void updateGlobal({ appAutoLock: o.id })}
            >
              <Text
                style={{
                  color: global.appAutoLock === o.id ? brand.blue : theme.text,
                  fontWeight: '600',
                  fontSize: 13,
                }}
              >
                {o.label}
              </Text>
            </Pressable>
          ))}
        </View>

        <Text style={[styles.section, { color: theme.textMuted }]}>Screenshot policy</Text>
        <View style={styles.chips}>
          {screenshotOptions.map((o) => (
            <Pressable
              key={o.id}
              style={[
                styles.chip,
                {
                  borderColor: global.defaultScreenshotPolicy === o.id ? brand.blue : theme.inputBorder,
                  backgroundColor:
                    global.defaultScreenshotPolicy === o.id
                      ? 'rgba(34, 158, 217, 0.12)'
                      : theme.inputBg,
                },
              ]}
              onPress={() => void updateGlobal({ defaultScreenshotPolicy: o.id })}
            >
              <Text
                style={{
                  color: global.defaultScreenshotPolicy === o.id ? brand.blue : theme.text,
                  fontWeight: '600',
                  fontSize: 13,
                }}
              >
                {o.label}
              </Text>
            </Pressable>
          ))}
        </View>

        {!showPinSetup ? (
          <Pressable
            style={[styles.actionBtn, { borderColor: theme.inputBorder }]}
            onPress={() => setShowPinSetup(true)}
          >
            <Text style={{ color: theme.text, fontWeight: '600' }}>Change PIN</Text>
          </Pressable>
        ) : (
          <View style={styles.pinBlock}>
            <Text style={[styles.section, { color: theme.text }]}>
              {pendingPin ? 'Confirm PIN' : 'New PIN'}
            </Text>
            <SecureChatPinInput
              mode="pin"
              onComplete={async (pin) => {
                if (!pendingPin) {
                  setPendingPin(pin);
                  return;
                }
                if (pin !== pendingPin) {
                  Alert.alert('PIN mismatch', 'Try again.');
                  setPendingPin('');
                  return;
                }
                await setupPin(pin);
                setShowPinSetup(false);
                setPendingPin('');
                Alert.alert('PIN updated', 'Your secure unlock PIN was saved.');
              }}
            />
          </View>
        )}

        <Pressable
          style={[styles.actionBtn, { borderColor: theme.inputBorder }]}
          onPress={() => {
            Alert.prompt?.(
              'Recovery phrase',
              'Enter a word only you know (used to recover access)',
              async (text) => {
                if (text?.trim()) {
                  await setupRecovery(text.trim(), 'Custom recovery');
                  Alert.alert('Recovery saved', 'You can use this if you forget your PIN.');
                }
              }
            );
            if (!Alert.prompt) {
              Alert.alert('Recovery', 'Set recovery from a chat’s Secure Chat setup on this device.');
            }
          }}
        >
          <Text style={{ color: theme.text, fontWeight: '600' }}>Set recovery verification</Text>
        </Pressable>

        <Pressable
          style={[styles.dangerBtn, { backgroundColor: theme.errorBg, borderColor: theme.errorBorder }]}
          onPress={() => {
            Alert.alert(
              'Reset Secure Chat?',
              'This removes all locks, hidden chats, and stored PINs on this device.',
              [
                { text: 'Cancel', style: 'cancel' },
                {
                  text: 'Reset',
                  style: 'destructive',
                  onPress: () => void resetSecureChat(),
                },
              ]
            );
          }}
        >
          <Text style={{ color: theme.errorText, fontWeight: '600' }}>Reset all secure chat data</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}

function SettingSwitch({
  theme,
  label,
  sub,
  value,
  onChange,
}: {
  theme: { text: string; textMuted: string; inputBorder: string };
  label: string;
  sub?: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={[styles.row, { borderBottomColor: theme.inputBorder }]}>
      <View style={{ flex: 1 }}>
        <Text style={{ color: theme.text, fontWeight: '600', fontSize: 15 }}>{label}</Text>
        {sub ? (
          <Text style={{ color: theme.textMuted, fontSize: 12, marginTop: 2 }}>{sub}</Text>
        ) : null}
      </View>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#94a3b8', true: brand.blue }}
        thumbColor="#f8fafc"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 8,
    paddingVertical: 8,
  },
  backBtn: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  topTitle: { flex: 1, textAlign: 'center', fontSize: 17, fontWeight: '700' },
  scroll: { padding: 16, paddingBottom: 40 },
  hero: {
    alignItems: 'center',
    padding: 20,
    borderRadius: 16,
    gap: 8,
    marginBottom: 20,
  },
  heroTitle: { fontSize: 18, fontWeight: '700' },
  heroSub: { textAlign: 'center', fontSize: 14, lineHeight: 20 },
  section: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: 16,
    marginBottom: 8,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 14,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  actionBtn: {
    marginTop: 16,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
  pinBlock: { marginTop: 12 },
  dangerBtn: {
    marginTop: 28,
    paddingVertical: 14,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
  },
});
