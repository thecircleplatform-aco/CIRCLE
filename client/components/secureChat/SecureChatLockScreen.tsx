import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { BlurView } from 'expo-blur';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { Fingerprint, Lock, ShieldCheck } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { brand } from '../../src/shared/theme/tokens';
import { biometricLabel } from '../../lib/secureChat/biometric';
import { secureKeyFor } from '../../lib/secureChat/types';
import type { ChatRowKind } from '../../hooks/useChatListPreferencesStore';
import { useSecureChatStore } from '../../hooks/useSecureChatStore';
import { SecureChatPinInput } from './SecureChatPinInput';

type Props = {
  title?: string;
  subtitle?: string;
  kind?: ChatRowKind;
  listRowId?: string;
  onUnlocked: () => void;
  onCancel?: () => void;
  compact?: boolean;
};

export function SecureChatLockScreen({
  title = 'Secure Chat',
  subtitle = 'Your conversation is protected',
  kind,
  listRowId,
  onUnlocked,
  onCancel,
  compact = false,
}: Props) {
  const { theme } = useShellTheme();
  const insets = useSafeAreaInsets();
  const biometric = useSecureChatStore((s) => s.biometric);
  const unlockWithPin = useSecureChatStore((s) => s.unlockWithPin);
  const unlockWithPassword = useSecureChatStore((s) => s.unlockWithPassword);
  const unlockWithBiometric = useSecureChatStore((s) => s.unlockWithBiometric);
  const refreshBiometric = useSecureChatStore((s) => s.refreshBiometric);

  const [mode, setMode] = useState<'biometric' | 'pin' | 'password'>('biometric');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const chatKey =
    kind && listRowId ? secureKeyFor(kind, listRowId) : undefined;

  useEffect(() => {
    void refreshBiometric();
  }, [refreshBiometric]);

  const tryBiometric = useCallback(async () => {
    setBusy(true);
    setError(null);
    const res = await unlockWithBiometric(chatKey);
    setBusy(false);
    if (res.ok) onUnlocked();
    else setError(res.error ?? null);
  }, [chatKey, onUnlocked, unlockWithBiometric]);

  useEffect(() => {
    if (biometric?.available && mode === 'biometric') {
      const t = setTimeout(() => void tryBiometric(), 400);
      return () => clearTimeout(t);
    }
  }, [biometric?.available, mode, tryBiometric]);

  const onPin = async (pin: string) => {
    setBusy(true);
    setError(null);
    const res = await unlockWithPin(pin, chatKey);
    setBusy(false);
    if (res.ok) onUnlocked();
    else setError(res.error ?? null);
  };

  const onPassword = async (pw: string) => {
    setBusy(true);
    setError(null);
    const res = await unlockWithPassword(pw, chatKey);
    setBusy(false);
    if (res.ok) onUnlocked();
    else setError(res.error ?? null);
  };

  const bioLabel = biometric ? biometricLabel(biometric.primaryType) : 'Biometric';

  const content = (
    <Animated.View entering={FadeIn.duration(320)} style={[styles.card, compact && styles.cardCompact]}>
      <View style={[styles.iconRing, { borderColor: brand.blueSoft }]}>
        <ShieldCheck size={32} color={brand.blue} strokeWidth={1.8} />
      </View>
      <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
      <Text style={[styles.sub, { color: theme.textMuted }]}>{subtitle}</Text>

      <View style={[styles.statusPill, { backgroundColor: 'rgba(34, 158, 217, 0.12)' }]}>
        <Lock size={12} color={brand.blue} strokeWidth={2.5} />
        <Text style={[styles.statusText, { color: brand.blue }]}>Protected</Text>
      </View>

      {busy ? <ActivityIndicator color={brand.blue} style={{ marginVertical: 16 }} /> : null}

      {mode === 'biometric' && biometric?.available ? (
        <Animated.View entering={FadeInDown.duration(280)} style={styles.bioBlock}>
          <Pressable style={styles.bioBtn} onPress={() => void tryBiometric()}>
            <Fingerprint size={48} color={brand.blue} strokeWidth={1.5} />
            <Text style={[styles.bioLabel, { color: theme.text }]}>Unlock with {bioLabel}</Text>
          </Pressable>
        </Animated.View>
      ) : null}

      {mode === 'pin' ? (
        <SecureChatPinInput mode="pin" length={6} onComplete={onPin} error={error} />
      ) : null}

      {mode === 'password' ? (
        <SecureChatPinInput mode="password" onComplete={onPassword} error={error} />
      ) : null}

      <View style={styles.switchRow}>
        {biometric?.available ? (
          <Pressable onPress={() => { setMode('biometric'); setError(null); }}>
            <Text style={[styles.switchLink, { color: brand.blue }]}>
              {mode === 'biometric' ? '' : bioLabel}
            </Text>
          </Pressable>
        ) : null}
        <Pressable onPress={() => { setMode('pin'); setError(null); }}>
          <Text style={[styles.switchLink, { color: theme.textSecondary }]}>
            {mode === 'pin' ? 'Use password' : 'Use PIN'}
          </Text>
        </Pressable>
        {mode !== 'password' ? (
          <Pressable onPress={() => { setMode('password'); setError(null); }}>
            <Text style={[styles.switchLink, { color: theme.textSecondary }]}>Password</Text>
          </Pressable>
        ) : null}
      </View>
    </Animated.View>
  );

  return (
    <View
      style={[
        styles.root,
        {
          paddingTop: compact ? 24 : insets.top + 24,
          paddingBottom: insets.bottom + 24,
          backgroundColor: theme.mode === 'dark' ? brand.splashBottom : '#0f172a',
        },
      ]}
    >
      {Platform.OS === 'ios' ? (
        <BlurView intensity={40} tint="dark" style={StyleSheet.absoluteFill} />
      ) : (
        <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(2, 6, 23, 0.94)' }]} />
      )}
      {content}
      {onCancel ? (
        <Pressable style={styles.cancelTop} onPress={onCancel} hitSlop={12}>
          <Text style={{ color: '#94a3b8', fontWeight: '600', fontSize: 15 }}>Cancel</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 24,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    alignItems: 'center',
    gap: 10,
  },
  cardCompact: { maxWidth: 360 },
  iconRing: {
    width: 72,
    height: 72,
    borderRadius: 36,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
  },
  title: {
    fontSize: 24,
    fontWeight: '700',
    letterSpacing: -0.4,
    textAlign: 'center',
  },
  sub: {
    fontSize: 15,
    lineHeight: 21,
    textAlign: 'center',
    maxWidth: 300,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 20,
    marginTop: 4,
    marginBottom: 8,
  },
  statusText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.3 },
  bioBlock: { alignItems: 'center', marginVertical: 12 },
  bioBtn: { alignItems: 'center', gap: 12, padding: 16 },
  bioLabel: { fontSize: 16, fontWeight: '600' },
  switchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'center',
    gap: 16,
    marginTop: 16,
  },
  switchLink: { fontSize: 14, fontWeight: '600' },
  cancelTop: { position: 'absolute', top: 56, right: 24, zIndex: 20, padding: 8 },
});
