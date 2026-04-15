import React, { useCallback, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { useAuthStore, setAuthSession } from '../hooks/useAuthStore';
import { completeLegacyAccount } from '../lib/authApi';
import { loadStoredAuth, saveAuthBundle } from '../lib/circleSession';

type Props = {
  onDone: () => void;
};

export default function CompleteLegacyAccountScreen({ onDone }: Props) {
  const { session } = useAuthStore();
  const [displayName, setDisplayName] = useState(session?.displayName || '');
  const [email, setEmail] = useState(session?.email || '');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = useCallback(async () => {
    if (!session?.accessToken || !session.userId) return;
    setError(null);
    if (displayName.trim().length < 2) return setError('Display name must be at least 2 characters.');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError('Enter a valid email.');
    if (password.length < 8) return setError('Password must be at least 8 characters.');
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
      });
      onDone();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }, [displayName, email, onDone, password, session]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>Complete your account</Text>
          <Text style={styles.sub}>Finish setup to protect your legacy account and keep data continuity.</Text>
          {error ? <Text style={styles.err}>{error}</Text> : null}
          <TextInput style={styles.input} value={displayName} onChangeText={setDisplayName} placeholder="Display name" placeholderTextColor="#94a3b8" />
          <TextInput style={styles.input} value={email} onChangeText={setEmail} placeholder="Email" placeholderTextColor="#94a3b8" autoCapitalize="none" />
          <TextInput style={styles.input} value={password} onChangeText={setPassword} placeholder="Create password" placeholderTextColor="#94a3b8" secureTextEntry />
          <Pressable style={styles.btn} onPress={() => void submit()} disabled={busy}>
            <Text style={styles.btnText}>{busy ? 'Saving...' : 'Complete account'}</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, justifyContent: 'center', padding: 20 },
  title: { color: '#fff', fontWeight: '900', fontSize: 30 },
  sub: { color: '#94a3b8', marginTop: 8, marginBottom: 16, fontWeight: '500' },
  err: { color: '#fecaca', marginBottom: 10, backgroundColor: '#450a0a', padding: 10, borderRadius: 10 },
  input: {
    backgroundColor: '#020617',
    borderWidth: 1,
    borderColor: 'rgba(148,163,184,0.35)',
    borderRadius: 12,
    color: '#e2e8f0',
    paddingHorizontal: 12,
    paddingVertical: 12,
    marginBottom: 10,
  },
  btn: { marginTop: 8, backgroundColor: '#5E5CE6', borderRadius: 12, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
