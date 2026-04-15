import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import { CircleIdSuccessModal } from '../components/register/CircleIdSuccessModal';
import { RegisterForm } from '../components/register/RegisterForm';
import { setAuthSession } from '../hooks/useAuthStore';
import { registerAccount, type AuthSuccess } from '../lib/authApi';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';
import { getOrCreateDeviceFingerprint } from '../lib/deviceFingerprint';

type Props = {
  onGoSignIn: () => void;
  onComplete: (result: AuthSuccess) => void;
};

export default function RegisterScreen({ onGoSignIn, onComplete }: Props) {
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<{ circleId: string; displayName: string; auth: AuthSuccess } | null>(
    null
  );

  const handleRegister = useCallback(
    async (body: {
      displayName: string;
      email: string;
      password: string;
      gender: 'male' | 'female' | 'other';
    }) => {
      setBusy(true);
      try {
        const mobileFingerprint = await getOrCreateDeviceFingerprint();
        const r = await registerAccount({ ...body, mobileFingerprint });
        await saveAuthBundle({
          userId: r.userId,
          displayName: r.displayName,
          chatId: r.chatId,
          accessToken: r.accessToken,
          refreshToken: r.refreshToken,
          circleId: r.circleId,
          email: r.email,
          isVerified: r.isVerified,
          requiresCompletion: r.requiresCompletion,
          needsOnboarding: r.needsOnboarding,
          avatarUrl: r.avatarUrl,
          gender: r.gender,
        });
        setMemoryAccessToken(r.accessToken);
        setAuthSession({
          userId: r.userId,
          displayName: r.displayName,
          chatId: r.chatId,
          circleId: r.circleId,
          email: r.email,
          isVerified: r.isVerified,
          accessToken: r.accessToken,
          requiresCompletion: r.requiresCompletion,
          needsOnboarding: r.needsOnboarding,
          avatarUrl: r.avatarUrl,
          gender: r.gender,
        });
        setSuccess({ circleId: r.circleId, displayName: r.displayName, auth: r });
      } finally {
        setBusy(false);
      }
    },
    []
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style="light" />
      <AnimatedAuthGrid />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.heroBlock}>
            <Text style={styles.hero}>Circle</Text>
            <Text style={styles.heroTag}>Messages that feel personal.</Text>
          </View>
          <RegisterForm onRegister={handleRegister} onGoSignIn={onGoSignIn} busy={busy} />
        </ScrollView>
      </KeyboardAvoidingView>
      <CircleIdSuccessModal
        visible={success !== null}
        circleId={success?.circleId ?? ''}
        displayName={success?.displayName ?? ''}
        onContinue={() => {
          if (!success) return;
          const auth = success.auth;
          setSuccess(null);
          onComplete(auth);
        }}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#000000',
  },
  flex: {
    flex: 1,
  },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingTop: 12,
    paddingBottom: 28,
    justifyContent: 'center',
  },
  heroBlock: {
    marginBottom: 22,
    alignItems: 'center',
  },
  hero: {
    fontSize: 40,
    fontWeight: '900',
    color: '#f8fafc',
    letterSpacing: -1.2,
  },
  heroTag: {
    marginTop: 8,
    fontSize: 15,
    color: '#cbd5e1',
    fontWeight: '500',
  },
});
