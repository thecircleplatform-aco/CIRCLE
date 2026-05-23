import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Check, Eye, EyeOff, Lock, Mail } from 'lucide-react-native';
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
import { motionEaseOut, motionMs, motionSpringCard } from '../lib/appMotion';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { requestPasswordReset, resetPassword } from '../lib/authApi';

type Step = 'request' | 'emailSent' | 'reset' | 'success';

type Props = {
  onBack: () => void;
  initialToken?: string;
};

export default function ForgotPasswordScreen({ onBack, initialToken }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);

  const [step, setStep] = useState<Step>(initialToken ? 'reset' : 'request');
  const [email, setEmail] = useState('');
  const [token, setToken] = useState(initialToken || '');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cardVisible = useSharedValue(0);
  const cardTranslateY = useSharedValue(16);

  useEffect(() => {
    cardVisible.value = 0;
    cardTranslateY.value = 16;
    cardVisible.value = withTiming(1, { duration: motionMs.enter, easing: motionEaseOut });
    cardTranslateY.value = withSpring(0, motionSpringCard);
  }, [cardVisible, cardTranslateY, step]);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: cardVisible.value,
    transform: [{ translateY: cardTranslateY.value }],
  }));

  const submitRequest = useCallback(async () => {
    setError(null);
    const emailNorm = email.trim().toLowerCase();
    if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
      setError(t('auth.passwordReset.error.invalidEmail'));
      return;
    }
    setBusy(true);
    try {
      await requestPasswordReset(emailNorm);
      setStep('emailSent');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'rate_limited') {
        setError(t('auth.login.error.rateLimited'));
      } else if (msg === 'bad_email') {
        setError(t('auth.passwordReset.error.invalidEmail'));
      } else {
        setError(t('auth.login.error.fallback'));
      }
    } finally {
      setBusy(false);
    }
  }, [email, t]);

  const submitReset = useCallback(async () => {
    setError(null);
    if (password.length < 8) {
      setError(t('auth.passwordReset.error.passwordWeak'));
      return;
    }
    if (password !== confirmPassword) {
      setError(t('auth.passwordReset.error.passwordMismatch'));
      return;
    }
    // Validate password strength
    if (!/[a-z]/.test(password) || !/[A-Z]/.test(password) || !/\d/.test(password) || !/[^A-Za-z0-9]/.test(password)) {
      setError(t('auth.passwordReset.error.passwordWeak'));
      return;
    }
    setBusy(true);
    try {
      await resetPassword(token, password);
      setStep('success');
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'bad_token') {
        setError(t('auth.passwordReset.error.expired'));
      } else if (msg === 'bad_password') {
        setError(t('auth.passwordReset.error.passwordWeak'));
      } else if (msg === 'rate_limited') {
        setError(t('auth.login.error.rateLimited'));
      } else {
        setError(t('auth.login.error.fallback'));
      }
    } finally {
      setBusy(false);
    }
  }, [token, password, confirmPassword, t]);

  const renderRequestStep = () => (
    <>
      <Text style={styles.title}>{t('auth.passwordReset.title')}</Text>
      <Text style={styles.sub}>{t('auth.passwordReset.body')}</Text>

      {error ? (
        <View style={styles.errBox}>
          <Text style={styles.errText}>{error}</Text>
        </View>
      ) : null}

      <Animated.View style={[styles.card, cardAnim]}>
        <Text style={styles.label}>{t('auth.passwordReset.email')}</Text>
        <View style={styles.inputWrap}>
          <Mail size={18} color={theme.placeholder} style={styles.icon} />
          <TextInput
            style={styles.input}
            placeholder={t('auth.passwordReset.email.placeholder')}
            placeholderTextColor={theme.placeholder}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            keyboardType="email-address"
            editable={!busy}
          />
        </View>

        <Pressable
          style={({ pressed }) => [styles.btn, (pressed || busy) && { opacity: 0.9 }]}
          onPress={() => void submitRequest()}
          disabled={busy}
        >
          <Text style={styles.btnText}>{busy ? t('auth.passwordReset.sending') : t('auth.passwordReset.send')}</Text>
        </Pressable>
      </Animated.View>
    </>
  );

  const renderEmailSentStep = () => (
    <>
      <Text style={styles.title}>{t('auth.passwordReset.checkEmail')}</Text>
      <Text style={styles.sub}>{t('auth.passwordReset.emailSent')}</Text>

      <Animated.View style={[styles.card, cardAnim, styles.centerCard]}>
        <View style={styles.successIcon}>
          <Mail size={48} color={theme.accent} />
        </View>
        <Pressable style={styles.secondaryBtn} onPress={onBack}>
          <Text style={styles.secondaryBtnText}>{t('auth.passwordReset.backToSignIn')}</Text>
        </Pressable>
      </Animated.View>
    </>
  );

  const renderResetStep = () => (
    <>
      <Text style={styles.title}>{t('auth.passwordReset.title')}</Text>
      <Text style={styles.sub}>{t('auth.passwordReset.body')}</Text>

      {error ? (
        <View style={styles.errBox}>
          <Text style={styles.errText}>{error}</Text>
        </View>
      ) : null}

      <Animated.View style={[styles.card, cardAnim]}>
        <Text style={styles.label}>{t('auth.passwordReset.newPassword')}</Text>
        <View style={styles.inputWrap}>
          <Lock size={18} color={theme.placeholder} style={styles.icon} />
          <TextInput
            style={styles.input}
            placeholder={t('auth.passwordReset.newPassword.placeholder')}
            placeholderTextColor={theme.placeholder}
            value={password}
            onChangeText={setPassword}
            secureTextEntry={!showPassword}
            editable={!busy}
          />
          <Pressable
            style={styles.eyeBtn}
            onPress={() => setShowPassword((v) => !v)}
            accessibilityLabel={showPassword ? 'Hide password' : 'Show password'}
          >
            {showPassword ? (
              <EyeOff size={20} color={theme.textMuted} />
            ) : (
              <Eye size={20} color={theme.textMuted} />
            )}
          </Pressable>
        </View>

        <Text style={[styles.label, { marginTop: 16 }]}>{t('auth.passwordReset.confirmPassword')}</Text>
        <View style={styles.inputWrap}>
          <Lock size={18} color={theme.placeholder} style={styles.icon} />
          <TextInput
            style={styles.input}
            placeholder={t('auth.passwordReset.confirmPassword.placeholder')}
            placeholderTextColor={theme.placeholder}
            value={confirmPassword}
            onChangeText={setConfirmPassword}
            secureTextEntry={!showConfirm}
            editable={!busy}
          />
          <Pressable
            style={styles.eyeBtn}
            onPress={() => setShowConfirm((v) => !v)}
            accessibilityLabel={showConfirm ? 'Hide confirm password' : 'Show confirm password'}
          >
            {showConfirm ? (
              <EyeOff size={20} color={theme.textMuted} />
            ) : (
              <Eye size={20} color={theme.textMuted} />
            )}
          </Pressable>
        </View>

        <Pressable
          style={({ pressed }) => [styles.btn, (pressed || busy) && { opacity: 0.9 }]}
          onPress={() => void submitReset()}
          disabled={busy}
        >
          <Text style={styles.btnText}>{busy ? t('auth.passwordReset.resetting') : t('auth.passwordReset.reset')}</Text>
        </Pressable>
      </Animated.View>
    </>
  );

  const renderSuccessStep = () => (
    <>
      <Text style={styles.title}>{t('auth.passwordReset.success')}</Text>
      <Text style={styles.sub}>{t('auth.passwordReset.successMessage')}</Text>

      <Animated.View style={[styles.card, cardAnim, styles.centerCard]}>
        <View style={styles.successIcon}>
          <Check size={48} color={theme.accent} />
        </View>
        <Pressable style={styles.btn} onPress={onBack}>
          <Text style={styles.btnText}>{t('auth.passwordReset.backToSignIn')}</Text>
        </Pressable>
      </Animated.View>
    </>
  );

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={styles.scroll} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          <View style={styles.topRow}>
            <Pressable style={styles.backRow} onPress={onBack} hitSlop={12}>
              <ArrowLeft color={theme.placeholder} size={22} />
              <Text style={styles.backText}>{t('auth.back')}</Text>
            </Pressable>
          </View>

          {step === 'request' && renderRequestStep()}
          {step === 'emailSent' && renderEmailSentStep()}
          {step === 'reset' && renderResetStep()}
          {step === 'success' && renderSuccessStep()}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    flex: { flex: 1 },
    scroll: {
      flexGrow: 1,
      paddingHorizontal: 20,
      paddingTop: 8,
      paddingBottom: 32,
      justifyContent: 'center',
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      marginBottom: 20,
    },
    backRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 6,
    },
    backText: {
      color: theme.textMuted,
      fontSize: 15,
      fontWeight: '600',
    },
    title: {
      fontSize: 28,
      fontWeight: '900',
      color: theme.text,
      letterSpacing: -0.5,
    },
    sub: {
      marginTop: 8,
      fontSize: 14,
      color: theme.textSecondary,
      fontWeight: '500',
      marginBottom: 18,
    },
    errBox: {
      backgroundColor: theme.errorBg,
      borderColor: theme.errorBorder,
      borderWidth: 1,
      borderRadius: 8,
      padding: 12,
      marginBottom: 14,
    },
    errText: { color: theme.errorText, fontWeight: '600', fontSize: 13 },
    card: {
      backgroundColor: theme.surface,
      borderWidth: 1,
      borderColor: theme.border,
      borderRadius: 10,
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
    centerCard: {
      alignItems: 'center',
      paddingVertical: 32,
    },
    label: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textSecondary,
      marginBottom: 8,
    },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: theme.inputBg,
      borderRadius: 8,
      borderWidth: 1,
      borderColor: theme.inputBorder,
      minHeight: 50,
    },
    icon: { marginLeft: 14, color: theme.placeholder },
    eyeBtn: { padding: 10, marginRight: 4 },
    input: {
      flex: 1,
      paddingVertical: 12,
      paddingHorizontal: 10,
      fontSize: 16,
      color: theme.text,
      fontWeight: '500',
    },
    btn: {
      marginTop: 22,
      backgroundColor: theme.accent,
      borderRadius: 8,
      paddingVertical: 15,
      alignItems: 'center',
      minHeight: 50,
    },
    btnText: {
      color: theme.accentFg,
      fontSize: 16,
      fontWeight: '800',
    },
    secondaryBtn: {
      marginTop: 16,
      paddingVertical: 12,
      alignItems: 'center',
    },
    secondaryBtnText: {
      color: theme.textSecondary,
      fontSize: 15,
      fontWeight: '700',
    },
    successIcon: {
      marginBottom: 20,
    },
  });
}
