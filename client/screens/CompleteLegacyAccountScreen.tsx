import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useAuthStore, setAuthSession } from '../hooks/useAuthStore';
import { completeLegacyAccount } from '../lib/authApi';
import { loadStoredAuth, saveAuthBundle } from '../lib/circleSession';

type Props = {
  onDone: () => void;
};

export default function CompleteLegacyAccountScreen({ onDone }: Props) {
  const { session } = useAuthStore();
  const { t } = useAppUiLocale();
  const [displayName, setDisplayName] = useState(session?.displayName || '');
  const [email, setEmail] = useState(session?.email || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async () => {
    if (!session?.accessToken || !session.userId) return;
    setError(null);
    if (displayName.trim().length < 2) return setError(t('legacy.error.displayName'));
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError(t('legacy.error.email'));
    if (password.length < 8) return setError(t('legacy.error.password'));
    setBusy(true);
    try {
      await completeLegacyAccount(session.accessToken, {
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        password,
      });
      const next = {
        ...session,
        displayName: displayName.trim(),
        email: email.trim().toLowerCase(),
        requiresCompletion: false,
      };
      setAuthSession(next);
      const stored = await loadStoredAuth();
      await saveAuthBundle({
        userId: next.userId,
        displayName: next.displayName,
        chatId: next.chatId,
        accessToken: next.accessToken || '',
        refreshToken: stored.refreshToken || '',
        circleId: next.circleId,
        email: next.email,
        isVerified: next.isVerified,
        requiresCompletion: false,
        needsOnboarding: next.needsOnboarding,
        avatarUrl: next.avatarUrl,
        gender: next.gender,
        country: next.country ?? stored.country ?? null,
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [displayName, email, onDone, password, session, t]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t('legacy.title')}</Text>
          <Text style={styles.sub}>{t('legacy.sub')}</Text>
          {error ? <Text style={styles.err}>{error}</Text> : null}
          <TextInput style={styles.input} value={displayName} onChangeText={setDisplayName} placeholder={t('legacy.displayName')} placeholderTextColor="#94a3b8" />
          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder={t('legacy.email')} placeholderTextColor="#94a3b8" autoCapitalize="none" />
          <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder={t('legacy.password')} placeholderTextColor="#94a3b8" secureTextEntry />
          <Pressable style={styles.btn} onPress={() => void submit()} disabled={busy}>
            <Text style={styles.btnText}>{busy ? t('legacy.saving') : t('legacy.complete')}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, paddingTop: 32, paddingHorizontal: 20, paddingBottom: 20 },
  title: { color: '#fff', fontWeight: '900', fontSize: 30 },
  sub: { color: '#94a3b8', marginTop: 8, marginBottom: 16, fontWeight: '500' },
  err: { color: '#fecaca', marginBottom: 10, backgroundColor: '#450a0a', padding: 10, borderRadius: 7 },
  input: {
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.35)',
    borderRadius: 8,
    color: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
      default: null,
    }),
  },
  btn: { marginTop: 8, backgroundColor: '#5E5CE6', borderRadius: 8, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
