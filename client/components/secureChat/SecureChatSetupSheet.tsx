import React, { useCallback, useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import {
  Clock,
  EyeOff,
  Fingerprint,
  Lock,
  ScanFace,
  Shield,
  BellOff,
  Camera,
  Ghost,
} from 'lucide-react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { brand } from '../../src/shared/theme/tokens';
import type { ChatRowKind } from '../../hooks/useChatListPreferencesStore';
import {
  secureChatHasCredentials,
  useSecureChatStore,
} from '../../hooks/useSecureChatStore';
import type {
  AutoLockDuration,
  SecureNotificationMode,
  ScreenshotPolicy,
} from '../../lib/secureChat/types';
import { biometricLabel } from '../../lib/secureChat/biometric';
import { pinMeetsRequirements, passwordMeetsRequirements } from '../../lib/secureChat/crypto';
import { SecureChatPinInput } from './SecureChatPinInput';

type Props = {
  visible: boolean;
  title: string;
  kind: ChatRowKind;
  listRowId: string;
  onClose: () => void;
  onEnabled?: () => void;
};

type SetupStep = 'options' | 'pin_setup' | 'pin_confirm' | 'password_setup' | 'done';

const AUTO_LOCK_OPTIONS: { id: AutoLockDuration; label: string }[] = [
  { id: 'instant', label: 'Instant' },
  { id: '30s', label: '30 seconds' },
  { id: '1m', label: '1 minute' },
  { id: '5m', label: '5 minutes' },
];

const NOTIF_OPTIONS: { id: SecureNotificationMode; label: string }[] = [
  { id: 'hidden_preview', label: 'Hidden preview' },
  { id: 'hidden_sender', label: 'Hidden sender' },
  { id: 'secure_only', label: 'Secure only' },
  { id: 'silent', label: 'Silent' },
];

export default function SecureChatSetupSheet({
  visible,
  title,
  kind,
  listRowId,
  onClose,
  onEnabled,
}: Props) {
  const { theme } = useShellTheme();
  const biometric = useSecureChatStore((s) => s.biometric);
  const getEntry = useSecureChatStore((s) => s.getEntry);
  const enableSecureChat = useSecureChatStore((s) => s.enableSecureChat);
  const updateEntry = useSecureChatStore((s) => s.updateEntry);
  const disableSecureChat = useSecureChatStore((s) => s.disableSecureChat);
  const setupPin = useSecureChatStore((s) => s.setupPin);
  const setupPassword = useSecureChatStore((s) => s.setupPassword);
  const refreshBiometric = useSecureChatStore((s) => s.refreshBiometric);

  const existing = getEntry(kind, listRowId);
  const isEnabled = existing.enabled;

  const [step, setStep] = useState<SetupStep>('options');
  const [hasCreds, setHasCreds] = useState(false);
  const [pendingPin, setPendingPin] = useState('');
  const [useBiometric, setUseBiometric] = useState(true);
  const [hideChat, setHideChat] = useState(false);
  const [autoLock, setAutoLock] = useState<AutoLockDuration>('1m');
  const [notifMode, setNotifMode] = useState<SecureNotificationMode>('hidden_preview');
  const [screenshotPolicy, setScreenshotPolicy] = useState<ScreenshotPolicy>('warn');
  const [incognito, setIncognito] = useState(false);
  const [secureMedia, setSecureMedia] = useState(true);
  const [secureNotifs, setSecureNotifs] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    void refreshBiometric();
    void secureChatHasCredentials().then(setHasCreds);
    const e = getEntry(kind, listRowId);
    setHideChat(e.hiddenFromList);
    setAutoLock(e.autoLock);
    setNotifMode(e.notificationMode);
    setScreenshotPolicy(e.screenshotPolicy);
    setIncognito(e.incognitoMode);
    setSecureMedia(e.secureMedia);
    setStep('options');
    setError(null);
  }, [visible, kind, listRowId, getEntry, refreshBiometric]);

  const applyProtection = useCallback(
    async (methods: ('biometric' | 'pin' | 'password')[]) => {
      await enableSecureChat(kind, listRowId, {
        unlockMethods: methods,
        hiddenFromList: hideChat,
        blurPreview: true,
        autoLock,
        notificationMode: secureNotifs ? notifMode : 'default',
        screenshotPolicy,
        incognitoMode: incognito,
        secureMedia,
        blockDownloads: secureMedia,
      });
      setStep('done');
      onEnabled?.();
    },
    [
      autoLock,
      enableSecureChat,
      hideChat,
      incognito,
      kind,
      listRowId,
      notifMode,
      onEnabled,
      screenshotPolicy,
      secureMedia,
      secureNotifs,
    ]
  );

  const finishWithExistingCreds = async () => {
    const methods: ('biometric' | 'pin' | 'password')[] = [];
    if (useBiometric && biometric?.available) methods.push('biometric');
    methods.push('pin');
    await applyProtection(methods);
  };

  const sheetBg = theme.mode === 'dark' ? theme.elevated : theme.surface;

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose} />
      <View style={[styles.sheet, { backgroundColor: sheetBg, borderColor: theme.borderSubtle }]}>
        <View style={styles.handle} />
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <View style={styles.header}>
            <View style={[styles.headerIcon, { backgroundColor: 'rgba(34, 158, 217, 0.15)' }]}>
              <Shield size={22} color={brand.blue} strokeWidth={2} />
            </View>
            <Text style={[styles.sheetTitle, { color: theme.text }]}>Secure Chat</Text>
            <Text style={[styles.sheetSub, { color: theme.textMuted }]} numberOfLines={2}>
              {title}
            </Text>
          </View>

          {step === 'options' ? (
            <>
              {isEnabled ? (
                <Pressable
                  style={[styles.dangerBtn, { borderColor: theme.errorBorder, backgroundColor: theme.errorBg }]}
                  onPress={() => {
                    void disableSecureChat(kind, listRowId);
                    onClose();
                  }}
                >
                  <Text style={[styles.dangerText, { color: theme.errorText }]}>Remove protection</Text>
                </Pressable>
              ) : null}

              <OptionToggle
                theme={theme}
                icon={<Fingerprint size={20} color={brand.blue} />}
                label={
                  biometric?.available
                    ? `${biometricLabel(biometric.primaryType)} lock`
                    : 'Biometric lock'
                }
                sub="Unlock with device biometrics"
                value={useBiometric && Boolean(biometric?.available)}
                onValueChange={setUseBiometric}
                disabled={!biometric?.available}
              />
              <OptionToggle
                theme={theme}
                icon={<Lock size={20} color={brand.blue} />}
                label="PIN protection"
                sub={hasCreds ? 'PIN already set on this device' : 'Set a 4–6 digit PIN'}
                value
                onValueChange={() => {}}
                disabled
              />
              <Pressable
                style={styles.linkRow}
                onPress={() => setStep(hasCreds ? 'options' : 'pin_setup')}
              >
                <Text style={{ color: brand.blue, fontWeight: '600' }}>
                  {hasCreds ? 'Change PIN' : 'Set PIN'}
                </Text>
              </Pressable>
              <Pressable style={styles.linkRow} onPress={() => setStep('password_setup')}>
                <Text style={{ color: brand.blue, fontWeight: '600' }}>Set password</Text>
              </Pressable>

              <OptionToggle
                theme={theme}
                icon={<EyeOff size={20} color={brand.blue} />}
                label="Hide chat"
                sub="Remove from main list — access via Secure Vault"
                value={hideChat}
                onValueChange={setHideChat}
              />
              <OptionToggle
                theme={theme}
                icon={<BellOff size={20} color={brand.blue} />}
                label="Secure notifications"
                sub="Hide message previews in notifications"
                value={secureNotifs}
                onValueChange={setSecureNotifs}
              />
              <OptionToggle
                theme={theme}
                icon={<Camera size={20} color={brand.blue} />}
                label="Screenshot protection"
                sub="Warn or block screenshots"
                value={screenshotPolicy !== 'allow'}
                onValueChange={(v) => setScreenshotPolicy(v ? 'warn' : 'allow')}
              />
              <OptionToggle
                theme={theme}
                icon={<Ghost size={20} color={brand.blue} />}
                label="Incognito mode"
                sub="Minimize traces in previews and recents"
                value={incognito}
                onValueChange={setIncognito}
              />
              <OptionToggle
                theme={theme}
                icon={<ScanFace size={20} color={brand.blue} />}
                label="Secure media"
                sub="Blur thumbnails and limit downloads"
                value={secureMedia}
                onValueChange={setSecureMedia}
              />

              <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Auto-lock timer</Text>
              <View style={styles.chipRow}>
                {AUTO_LOCK_OPTIONS.map((o) => (
                  <Pressable
                    key={o.id}
                    style={[
                      styles.chip,
                      {
                        borderColor: autoLock === o.id ? brand.blue : theme.inputBorder,
                        backgroundColor: autoLock === o.id ? 'rgba(34, 158, 217, 0.12)' : theme.inputBg,
                      },
                    ]}
                    onPress={() => setAutoLock(o.id)}
                  >
                    <Clock size={14} color={autoLock === o.id ? brand.blue : theme.icon} />
                    <Text style={{ color: autoLock === o.id ? brand.blue : theme.text, fontSize: 13, fontWeight: '600' }}>
                      {o.label}
                    </Text>
                  </Pressable>
                ))}
              </View>

              {secureNotifs ? (
                <>
                  <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>Notification privacy</Text>
                  <View style={styles.chipRow}>
                    {NOTIF_OPTIONS.map((o) => (
                      <Pressable
                        key={o.id}
                        style={[
                          styles.chip,
                          {
                            borderColor: notifMode === o.id ? brand.blue : theme.inputBorder,
                            backgroundColor:
                              notifMode === o.id ? 'rgba(34, 158, 217, 0.12)' : theme.inputBg,
                          },
                        ]}
                        onPress={() => setNotifMode(o.id)}
                      >
                        <Text
                          style={{
                            color: notifMode === o.id ? brand.blue : theme.text,
                            fontSize: 12,
                            fontWeight: '600',
                          }}
                        >
                          {o.label}
                        </Text>
                      </Pressable>
                    ))}
                  </View>
                </>
              ) : null}

              <Pressable
                style={[styles.primaryBtn, { backgroundColor: brand.blue }]}
                onPress={() => {
                  if (hasCreds) void finishWithExistingCreds();
                  else setStep('pin_setup');
                }}
              >
                <Shield size={18} color="#fff" strokeWidth={2.2} />
                <Text style={styles.primaryText}>
                  {isEnabled ? 'Update protection' : 'Enable Secure Chat'}
                </Text>
              </Pressable>
            </>
          ) : null}

          {step === 'pin_setup' ? (
            <>
              <Text style={[styles.stepTitle, { color: theme.text }]}>Create your PIN</Text>
              <SecureChatPinInput
                mode="pin"
                length={6}
                error={error}
                onComplete={(pin) => {
                  if (!pinMeetsRequirements(pin)) {
                    setError('PIN must be 4–6 digits');
                    return;
                  }
                  setPendingPin(pin);
                  setStep('pin_confirm');
                  setError(null);
                }}
              />
            </>
          ) : null}

          {step === 'pin_confirm' ? (
            <>
              <Text style={[styles.stepTitle, { color: theme.text }]}>Confirm your PIN</Text>
              <SecureChatPinInput
                mode="pin"
                length={6}
                error={error}
                onComplete={async (pin) => {
                  if (pin !== pendingPin) {
                    setError('PINs do not match');
                    return;
                  }
                  await setupPin(pin);
                  const methods: ('biometric' | 'pin' | 'password')[] = ['pin'];
                  if (useBiometric && biometric?.available) methods.unshift('biometric');
                  await applyProtection(methods);
                }}
              />
            </>
          ) : null}

          {step === 'password_setup' ? (
            <>
              <Text style={[styles.stepTitle, { color: theme.text }]}>Create password</Text>
              <SecureChatPinInput
                mode="password"
                error={error}
                onComplete={async (pw) => {
                  if (!passwordMeetsRequirements(pw)) {
                    setError('Password must be at least 8 characters');
                    return;
                  }
                  await setupPassword(pw);
                  await applyProtection(['password']);
                }}
              />
            </>
          ) : null}

          {step === 'done' ? (
            <View style={styles.doneBlock}>
              <Shield size={40} color={brand.blue} strokeWidth={1.8} />
              <Text style={[styles.doneTitle, { color: theme.text }]}>Chat protected</Text>
              <Text style={[styles.doneSub, { color: theme.textMuted }]}>
                This conversation is now secured on this device.
              </Text>
              <Pressable style={[styles.primaryBtn, { backgroundColor: brand.blue }]} onPress={onClose}>
                <Text style={styles.primaryText}>Done</Text>
              </Pressable>
            </View>
          ) : null}

          {step !== 'done' && step !== 'options' ? (
            <Pressable onPress={() => setStep('options')} style={styles.backLink}>
              <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>Back</Text>
            </Pressable>
          ) : null}

          <Pressable onPress={onClose} style={styles.cancel}>
            <Text style={{ color: theme.textSecondary, fontWeight: '600' }}>Cancel</Text>
          </Pressable>
        </ScrollView>
      </View>
    </Modal>
  );
}

function OptionToggle({
  theme,
  icon,
  label,
  sub,
  value,
  onValueChange,
  disabled,
}: {
  theme: { text: string; textMuted: string };
  icon: React.ReactNode;
  label: string;
  sub: string;
  value: boolean;
  onValueChange: (v: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <View style={styles.optionRow}>
      {icon}
      <View style={styles.optionBody}>
        <Text style={[styles.optionLabel, { color: theme.text }]}>{label}</Text>
        <Text style={[styles.optionSub, { color: theme.textMuted }]}>{sub}</Text>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        disabled={disabled}
        trackColor={{ false: '#94a3b8', true: brand.blue }}
        thumbColor="#f8fafc"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  backdrop: { ...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(2, 6, 23, 0.55)' },
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    maxHeight: '92%',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingBottom: Platform.OS === 'ios' ? 28 : 16,
  },
  handle: {
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.5)',
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  scroll: { paddingHorizontal: 20, paddingBottom: 24, gap: 4 },
  header: { alignItems: 'center', marginBottom: 12, gap: 6 },
  headerIcon: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sheetTitle: { fontSize: 20, fontWeight: '700' },
  sheetSub: { fontSize: 14, textAlign: 'center' },
  sectionLabel: { fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 12 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginVertical: 8 },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
  },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  optionBody: { flex: 1 },
  optionLabel: { fontSize: 15, fontWeight: '600' },
  optionSub: { fontSize: 12, marginTop: 2 },
  linkRow: { paddingVertical: 6, paddingLeft: 44 },
  primaryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 15,
    borderRadius: 14,
    marginTop: 16,
  },
  primaryText: { color: '#fff', fontSize: 16, fontWeight: '700' },
  dangerBtn: {
    paddingVertical: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    marginBottom: 8,
  },
  dangerText: { fontWeight: '600', fontSize: 15 },
  stepTitle: { fontSize: 17, fontWeight: '700', textAlign: 'center', marginVertical: 12 },
  doneBlock: { alignItems: 'center', gap: 12, paddingVertical: 24 },
  doneTitle: { fontSize: 20, fontWeight: '700' },
  doneSub: { textAlign: 'center', fontSize: 14, lineHeight: 20 },
  backLink: { alignItems: 'center', paddingVertical: 12 },
  cancel: { alignItems: 'center', paddingVertical: 14, marginTop: 4 },
});
