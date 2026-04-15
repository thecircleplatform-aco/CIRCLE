import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Lock, Mail } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import { setAuthSession } from '../hooks/useAuthStore';
import { loginAccount, type AuthSuccess } from '../lib/authApi';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';

type Props = {
  onBack: () => void;
  onComplete: (result: AuthSuccess) => void;
};

export default function SignInScreen({ onBack, onComplete }: Props) {
  const [emailOrId, setEmailOrId] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const cardVisible = useSharedValue(0);

  useEffect(() => {
    cardVisible.value = withTiming(1, { duration: 300 });
  }, [cardVisible]);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: cardVisible.value,
    transform: [{ translateY: withSpring(cardVisible.value ? 0 : 16) }],
  }));

  const submit = useCallback(async () => {
    setError(null);
    const id = emailOrId.trim();
    if (!id || !password) {
      setError('Enter your email or Circle ID and password.');
      return;
    }
    setBusy(true);
    try {
      const r = await loginAccount({ emailOrCircleId: id, password });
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
      onComplete(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'bad_credentials') setError('Incorrect email, Circle ID, or password.');
      else if (msg === 'rate_limited') setError('Too many attempts. Try again shortly.');
      else if (msg === 'network_unreachable')
        setError(
          'Cannot reach the Circle server. On a phone, set EXPO_PUBLIC_CIRCLE_API_URL to http://YOUR_COMPUTER_IP:3004 in client/.env and restart Expo.'
        );
      else if (msg === 'invalid_server_response')
        setError('The server returned an unexpected response. Is the API running on port 3004?');
      else setError(msg || 'Sign in failed.');
    } finally {
      setBusy(false);
    }
  }, [emailOrId, password, onComplete]);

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
          <Pressable style={styles.backRow} onPress={onBack} hitSlop={12}>
            <ArrowLeft color="#94a3b8" size={22} />
            <Text style={styles.backText}>Back</Text>
          </Pressable>

          <Text style={styles.title}>Sign in</Text>
          <Text style={styles.sub}>Use your email or Circle ID (e.g. PH582471936).</Text>

          {error ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          ) : null}

          <Animated.View style={[styles.card, cardAnim]}>
            <Text style={styles.label}>Email or Circle ID</Text>
            <View style={styles.inputWrap}>
              <Mail size={18} color="#94a3b8" style={styles.icon} />
              <TextInput
                style={styles.input}
                placeholder="you@example.com or PH582471936"
                placeholderTextColor="#94a3b8"
                value={emailOrId}
                onChangeText={setEmailOrId}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
              />
            </View>

            <Text style={[styles.label, { marginTop: 16 }]}>Password</Text>
            <View style={styles.inputWrap}>
              <Lock size={18} color="#94a3b8" style={styles.icon} />
              <TextInput
                style={styles.input}
                placeholder="Password"
                placeholderTextColor="#94a3b8"
                value={password}
                onChangeText={setPassword}
                secureTextEntry
                editable={!busy}
              />
            </View>

            <Pressable
              style={({ pressed }) => [styles.btn, (pressed || busy) && { opacity: 0.9 }]}
              onPress={() => void submit()}
              disabled={busy}
            >
              <Text style={styles.btnText}>{busy ? 'Signing in...' : 'Sign in'}</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#000000',
  },
  flex: { flex: 1 },
  scroll: {
    flexGrow: 1,
    paddingHorizontal: 20,
    paddingTop: 8,
    paddingBottom: 32,
    justifyContent: 'center',
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    marginBottom: 20,
    paddingVertical: 6,
  },
  backText: {
    color: '#94a3b8',
    fontSize: 15,
    fontWeight: '600',
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: '#f8fafc',
    letterSpacing: -0.5,
  },
  sub: {
    marginTop: 8,
    fontSize: 14,
    color: '#cbd5e1',
    fontWeight: '500',
    marginBottom: 18,
  },
  errBox: {
    backgroundColor: '#450a0a',
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errText: { color: '#fecaca', fontWeight: '600', fontSize: 13 },
  card: {
    backgroundColor: 'rgba(10, 16, 32, 0.62)',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.34)',
    borderRadius: 20,
    padding: 20,
    ...Platform.select({
      web: {
        boxShadow: '0 20px 80px rgba(0,0,0,0.45)',
      },
      default: {
        elevation: 10,
        shadowColor: '#000',
        shadowOpacity: 0.34,
        shadowRadius: 22,
      },
    }),
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: '#dbeafe',
    marginBottom: 8,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.8)',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.42)',
    minHeight: 50,
  },
  icon: { marginLeft: 14 },
  input: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    fontSize: 16,
    color: '#f8fafc',
    fontWeight: '500',
  },
  btn: {
    marginTop: 22,
    backgroundColor: '#4f46e5',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    minHeight: 50,
  },
  btnText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '800',
  },
});
