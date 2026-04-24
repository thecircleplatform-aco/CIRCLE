import { StatusBar } from 'expo-status-bar';
import { ArrowLeft, Lock, Mail } from 'lucide-react-native';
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
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { setAuthSession } from '../hooks/useAuthStore';
import { loginAccount, type AuthSuccess } from '../lib/authApi';
import { countryFlagSource } from '../lib/countries';
import { showCircleApiDevHintsInUi } from '../lib/circleApiEnv';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';

type Props = {
  onBack: () => void;
  onComplete: (result: AuthSuccess) => void;
};

export default function SignInScreen({ onBack, onComplete }: Props) {
  const { theme } = useShellTheme();
  const { t, lang, setLang } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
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
      setError(t('auth.login.error.missingFields'));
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
              ? window.location.port || '8003'
              : '8003';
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
  }, [emailOrId, password, onComplete, t]);

  const goToSignUp = useCallback(() => {
    onBack();
  }, [onBack]);

  const forgotPassword = useCallback(() => {
    Alert.alert(
      t('auth.passwordReset.title'),
      t('auth.passwordReset.body'),
      [
        { text: t('auth.cancel'), style: 'cancel' },
        { text: t('auth.goToSignUp'), onPress: goToSignUp },
      ]
    );
  }, [goToSignUp, t]);

  const toggleLang = useCallback(() => {
    void setLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setLang]);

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
                secureTextEntry
                editable={!busy}
              />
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
          </Animated.View>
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
  input: {
    flex: 1,
    paddingVertical: 12,
    paddingHorizontal: 10,
    fontSize: 16,
    color: theme.text,
    fontWeight: '500',
    ...Platform.select({
      web: {
        outlineStyle: 'none',
      },
      default: null,
    }),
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
});
}
