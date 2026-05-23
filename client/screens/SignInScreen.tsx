import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Eye, EyeOff, Lock, Mail, QrCode } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Image,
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
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import QrLoginEntryPanel from '../components/auth/QrLoginEntryPanel';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { setAuthSession } from '../hooks/useAuthStore';
import AccountRestoreModal from '../components/auth/AccountRestoreModal';
import {
  isAccountPendingDeletion,
  loginAccount,
  restoreDeletedAccount,
  type AccountPendingDeletion,
  type AuthSuccess,
} from '../lib/authApi';
import { countryFlagSource } from '../lib/countries';
import { showCircleApiDevHintsInUi } from '../lib/circleApiEnv';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';

type Props = {
  onBack: () => void;
  onComplete: (result: AuthSuccess) => void;
  onForgotPassword?: () => void;
};

export default function SignInScreen({ onBack, onComplete, onForgotPassword }: Props) {
  const { theme } = useShellTheme();
  const { t, lang, setLang } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
  const [emailOrId, setEmailOrId] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [qrOpen, setQrOpen] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState<AccountPendingDeletion | null>(null);
  const [restoreBusy, setRestoreBusy] = useState(false);
  const cardVisible = useSharedValue(0);
  const cardTranslateY = useSharedValue(16);

  useEffect(() => {
    cardVisible.value = withTiming(1, { duration: motionMs.enter, easing: motionEaseOut });
    cardTranslateY.value = withSpring(0, motionSpringCard);
  }, [cardVisible, cardTranslateY]);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: cardVisible.value,
    transform: [{ translateY: cardTranslateY.value }],
  }));

  const persistAuthSuccess = useCallback(
    async (r: AuthSuccess) => {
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
        country: r.country ?? null,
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
        country: r.country ?? null,
      });
      onComplete(r);
    },
    [onComplete]
  );

  const submit = useCallback(async () => {
    setError(null);
    const id = emailOrId.trim();
    if (!id || !password) {
      setError(t('auth.login.error.missingFields'));
      return;
    }
    setBusy(true);
    try {
      const r = await loginAccount({ emailOrCircleId: id, password });
      if (isAccountPendingDeletion(r)) {
        setPendingDeletion(r);
        return;
      }
      await persistAuthSuccess(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'bad_credentials') setError(t('auth.login.error.badCredentials'));
      else if (msg === 'rate_limited') setError(t('auth.login.error.rateLimited'));
      else if (msg === 'network_unreachable') {
        const dev = showCircleApiDevHintsInUi();
        let copy = dev ? t('auth.login.error.networkDev') : t('auth.login.error.networkProd');
        if (dev) {
          const p =
            Platform.OS === 'web' && typeof window !== 'undefined'
              ? window.location.port || '8005'
              : '8005';
          copy = copy.replace(/\{port\}/g, p);
        }
        setError(copy);
      }
      else if (msg === 'invalid_server_response')
        setError(
          showCircleApiDevHintsInUi()
            ? t('auth.login.error.invalidResponseDev')
            : t('auth.login.error.invalidResponseProd')
        );
      else setError(msg || t('auth.login.error.fallback'));
    } finally {
      setBusy(false);
    }
  }, [emailOrId, password, persistAuthSuccess, t]);

  const goToSignUp = useCallback(() => {
    onBack();
  }, [onBack]);

  const forgotPassword = useCallback(() => {
    if (onForgotPassword) {
      onForgotPassword();
    }
  }, [onForgotPassword]);

  const toggleLang = useCallback(() => {
    void setLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setLang]);

  const dismissRestore = useCallback(() => {
    setPendingDeletion(null);
  }, []);

  const confirmRestore = useCallback(async () => {
    if (!pendingDeletion) return;
    const id = emailOrId.trim();
    setRestoreBusy(true);
    try {
      const r = await restoreDeletedAccount({ emailOrCircleId: id, password });
      setPendingDeletion(null);
      await persistAuthSuccess(r);
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (msg === 'deletion_expired') setError(t('settings.restoreExpired'));
      else if (msg === 'bad_credentials') setError(t('auth.login.error.badCredentials'));
      else setError(msg || t('settings.restoreFailed'));
    } finally {
      setRestoreBusy(false);
    }
  }, [emailOrId, password, pendingDeletion, persistAuthSuccess, t]);

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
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
          <View style={styles.topRow}>
            <Pressable style={styles.backRow} onPress={onBack} hitSlop={12}>
              <ArrowLeft color={theme.placeholder} size={22} />
              <Text style={styles.backText}>{t('auth.back')}</Text>
            </Pressable>
            <Pressable style={styles.langBtn} onPress={toggleLang} hitSlop={10}>
              <Image source={countryFlagSource('CN')} style={styles.langFlag} resizeMode="cover" />
              <Text style={styles.langText}>{lang === 'zh' ? t('auth.switchToEnglish') : t('auth.switchToChinese')}</Text>
            </Pressable>
          </View>

          <Text style={styles.title}>{t('auth.signIn.title')}</Text>
          <Text style={styles.sub}>{t('auth.signIn.sub')}</Text>

          {error ? (
            <View style={styles.errBox}>
              <Text style={styles.errText}>{error}</Text>
            </View>
          ) : null}

          <Animated.View style={[styles.card, cardAnim]}>
            <Text style={styles.label}>{t('auth.emailOrCircleId')}</Text>
            <View style={styles.inputWrap}>
              <Mail size={18} color={theme.placeholder} style={styles.icon} />
              <TextInput
                style={styles.input}
                placeholder={t('auth.emailOrCircleId.placeholder')}
                placeholderTextColor={theme.placeholder}
                value={emailOrId}
                onChangeText={setEmailOrId}
                autoCapitalize="none"
                autoCorrect={false}
                editable={!busy}
              />
            </View>

            <Text style={[styles.label, { marginTop: 16 }]}>{t('auth.password')}</Text>
            <View style={styles.inputWrap}>
              <Lock size={18} color={theme.placeholder} style={styles.icon} />
              <TextInput
                style={styles.input}
                placeholder={t('auth.password.placeholder')}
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

            <Pressable
              style={({ pressed }) => [styles.btn, (pressed || busy) && { opacity: 0.9 }]}
              onPress={() => void submit()}
              disabled={busy}
            >
              <Text style={styles.btnText}>{busy ? t('auth.signIn.submitting') : t('auth.signIn.submit')}</Text>
            </Pressable>
            <View style={styles.authLinksRow}>
              <Pressable onPress={forgotPassword} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Text style={styles.authLinkText}>{t('auth.forgotPassword')}</Text>
              </Pressable>
              <Pressable onPress={goToSignUp} hitSlop={8} style={({ pressed }) => pressed && { opacity: 0.7 }}>
                <Text style={styles.authLinkText}>{t('auth.signUp')}</Text>
              </Pressable>
            </View>
            <Pressable
              style={({ pressed }) => [styles.qrRow, pressed && { opacity: 0.85 }]}
              onPress={() => setQrOpen(true)}
              disabled={busy}
            >
              <QrCode size={18} color={theme.accent} />
              <Text style={[styles.qrRowText, { color: theme.accent }]}>Log in with QR code</Text>
            </Pressable>
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
      {qrOpen ? (
        <View style={[StyleSheet.absoluteFill, { zIndex: 20 }]}>
          <QrLoginEntryPanel
            onCancel={() => setQrOpen(false)}
            onSuccess={async (r) => {
              try {
                await persistAuthSuccess(r);
              } finally {
                setQrOpen(false);
              }
            }}
          />
        </View>
      ) : null}
      <AccountRestoreModal
        visible={pendingDeletion != null}
        pending={pendingDeletion}
        busy={restoreBusy}
        onRestore={() => void confirmRestore()}
        onSignOut={dismissRestore}
      />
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
    paddingTop: 32,
    paddingBottom: 32,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 20,
  },
  backRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 6,
  },
  langBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: theme.border,
    backgroundColor: theme.inputBg,
    paddingHorizontal: 10,
    paddingVertical: 6,
  },
  langFlag: {
    width: 18,
    height: 12,
    borderRadius: 2,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.inputBorder,
  },
  langText: {
    color: theme.textSecondary,
    fontSize: 12,
    fontWeight: '800',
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
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 12,
    padding: 12,
    marginBottom: 14,
  },
  errText: { color: theme.errorText, fontWeight: '600', fontSize: 13 },
  card: {
    backgroundColor: theme.surface,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.border,
    borderRadius: 16,
    padding: 22,
    ...Platform.select({
      web: {
        boxShadow: '0 12px 40px rgba(15, 23, 42, 0.08)',
      },
      default: {
        elevation: 3,
        boxShadow: '0 6px 16px rgba(15, 23, 42, 0.06)',
      },
    }),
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
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: theme.inputBorder,
    minHeight: 52,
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
    borderRadius: 12,
    paddingVertical: 15,
    alignItems: 'center',
    minHeight: 52,
  },
  btnText: {
    color: theme.accentFg,
    fontSize: 16,
    fontWeight: '800',
  },
  authLinksRow: {
    marginTop: 14,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  authLinkText: {
    color: theme.textSecondary,
    fontWeight: '700',
    fontSize: 13,
  },
  qrRow: {
    marginTop: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 10,
  },
  qrRowText: {
    fontWeight: '800',
    fontSize: 14,
  },
});
}
