import React, { useCallback, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';

import { completeOnboarding } from '../lib/authApi';
import { useAuthStore, setAuthSession } from '../hooks/useAuthStore';
import { loadStoredAuth, saveAuthBundle } from '../lib/circleSession';

type Props = {
  onDone: () => void;
};

export default function WelcomeOnboardingScreen({ onDone }: Props) {
  const { session } = useAuthStore();
  const [busy, setBusy] = useState(false);

  const finish = useCallback(async () => {
    if (!session?.accessToken || !session.userId) return;
    setBusy(true);
    try {
      await completeOnboarding(session.accessToken);
      const next = { ...session, needsOnboarding: false };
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
        requiresCompletion: next.requiresCompletion,
        needsOnboarding: false,
        avatarUrl: next.avatarUrl,
        gender: next.gender,
      });
      onDone();
    } finally {
      setBusy(false);
    }
  }, [onDone, session]);

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="light" />
      <View style={styles.wrap}>
        <Text style={styles.title}>Welcome to Circle</Text>
        <Text style={styles.sub}>Discover communities, connect instantly, and start your first drop.</Text>
        <Pressable style={styles.btn} onPress={() => void finish()} disabled={busy}>
          <Text style={styles.btnText}>{busy ? 'Finishing...' : 'Continue to Circle'}</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#000' },
  wrap: { flex: 1, justifyContent: 'center', padding: 24 },
  title: { color: '#fff', fontSize: 34, fontWeight: '900' },
  sub: { color: '#94a3b8', marginTop: 8, fontSize: 15, lineHeight: 22, fontWeight: '500' },
  btn: { marginTop: 24, backgroundColor: '#5E5CE6', borderRadius: 14, paddingVertical: 14, alignItems: 'center' },
  btnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
});
