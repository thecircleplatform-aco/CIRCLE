import { StatusBar } from 'expo-status-bar';
import { Eye, EyeOff, Lock, Mail, ShieldCheck } from 'lucide-react-native';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../../components/AnimatedAuthGrid';
import { AdminAuthDesktopShell } from '../../components/auth/AdminAuthDesktopShell';
import AccountRestoreModal from '../../components/auth/AccountRestoreModal';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { setAuthSession } from '../../hooks/useAuthStore';
import {
  isAccountPendingDeletion,
  loginAccount,
  restoreDeletedAccount,
  type AccountPendingDeletion,
  type AuthSuccess,
} from '../../lib/authApi';
import { countryFlagSource } from '../../lib/countries';
import { authLoginNetworkErrorMessage } from '../../lib/authNetworkError';
import { showCircleApiDevHintsInUi } from '../../lib/circleApiEnv';
import { saveAuthBundle, setMemoryAccessToken } from '../../lib/circleSession';
import { webTextInputChromeFix } from '../../lib/webTextInputStyle';
import { motionEaseOut, motionMs, motionSpringCard } from '../../lib/appMotion';
import { isStudioPreviewMobileFrame } from '../../lib/studioPreviewRuntime';

type Props = {
  onComplete: (result: AuthSuccess) => void;
  onForgotPassword?: () => void;
};

/** Circle operator sign-in — same visual system as consumer login, admin-only copy and actions. */
export default function AdminSignInScreen({ onComplete, onForgotPassword }: Props) {
  const { theme } = useShellTheme();
  const { t, lang, setLang } = useAppUiLocale();
  const { width } = useWindowDimensions();
  const isWideWeb = Platform.OS === 'web' && width >= 900 && !isStudioPreviewMobileFrame();
  const styles = React.useMemo(() => makeStyles(theme, isWideWeb), [theme, isWideWeb]);
  const inputWebStyle = React.useMemo(() => webTextInputChromeFix(theme), [theme]);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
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
    const id = email.trim();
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
        setError(authLoginNetworkErrorMessage(t));
      } else if (msg === 'invalid_server_response') {
        setError(
          showCircleApiDevHintsInUi()
            ? t('auth.login.error.invalidResponseDev')
            : t('auth.login.error.invalidResponseProd')
        );
      } else setError(msg || t('auth.login.error.fallback'));
    } finally {
      setBusy(false);
    }
  }, [email, password, persistAuthSuccess, t]);

  const toggleLang = useCallback(() => {
    void setLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setLang]);

  const dismissRestore = useCallback(() => {
    setPendingDeletion(null);
  }, []);

  const confirmRestore = useCallback(async () => {
    if (!pendingDeletion) return;
    const id = email.trim();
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
  }, [email, password, pendingDeletion, persistAuthSuccess, t]);

  return (
    <AdminAuthDesktopShell>
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
        {!isWideWeb ? <AnimatedAuthGrid /> : null}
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
              <View style={styles.badgeRow}>
                <ShieldCheck size={16} color={theme.accent} />
                <Text style={styles.badgeText}>{t('auth.admin.hero.brandSub')}</Text>
              </View>
              <Pressable style={styles.langBtn} onPress={toggleLang} hitSlop={10}>
                <Image source={countryFlagSource('CN')} style={styles.langFlag} resizeMode="cover" />
                <Text style={styles.langText}>
                  {lang === 'zh' ? t('auth.switchToEnglish') : t('auth.switchToChinese')}
                </Text>
              </Pressable>
            </View>

            <Text style={styles.title}>{t('auth.adminSignIn.title')}</Text>
            <Text style={styles.sub}>{t('auth.adminSignIn.sub')}</Text>

            {error ? (
              <View style={styles.errBox}>
                <Text style={styles.errText}>{error}</Text>
              </View>
            ) : null}

            <Animated.View style={[styles.card, cardAnim]}>
              <Text style={styles.label}>{t('auth.email')}</Text>
              <View style={styles.inputWrap}>
                <Mail size={18} color={theme.placeholder} style={styles.icon} />
                <TextInput
                  style={[styles.input, inputWebStyle]}
                  placeholder={t('auth.email.placeholder')}
                  placeholderTextColor={theme.placeholder}
                  value={email}
                  onChangeText={setEmail}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  keyboardType="email-address"
                  autoComplete="username"
                  editable={!busy}
                />
              </View>

              <Text style={[styles.label, { marginTop: 16 }]}>{t('auth.password')}</Text>
              <View style={styles.inputWrap}>
                <Lock size={18} color={theme.placeholder} style={styles.icon} />
                <TextInput
                  style={[styles.input, inputWebStyle]}
                  placeholder={t('auth.password.placeholder')}
                  placeholderTextColor={theme.placeholder}
                  value={password}
                  onChangeText={setPassword}
                  secureTextEntry={!showPassword}
                  spellCheck={false}
                  autoComplete="current-password"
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
                <Text style={styles.btnText}>
                  {busy ? t('auth.signIn.submitting') : t('auth.adminSignIn.submit')}
                </Text>
              </Pressable>

              {onForgotPassword ? (
                <Pressable
                  onPress={onForgotPassword}
                  hitSlop={8}
                  style={({ pressed }) => [styles.forgotRow, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.forgotText}>{t('auth.forgotPassword')}</Text>
                </Pressable>
              ) : null}
            </Animated.View>
          </ScrollView>
        </KeyboardAvoidingView>
        <AccountRestoreModal
          visible={pendingDeletion != null}
          pending={pendingDeletion}
          busy={restoreBusy}
          onRestore={() => void confirmRestore()}
          onSignOut={dismissRestore}
        />
      </SafeAreaView>
    </AdminAuthDesktopShell>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme'], isWideWeb: boolean) {
  const isCompact = !isWideWeb;
  const isDark = theme.mode === 'dark';
  const fieldBg = isDark ? theme.surface2 : theme.inputBg;
  const fieldBorder = isDark ? theme.borderSubtle : theme.inputBorder;

  return StyleSheet.create({
    safe: { flex: 1, backgroundColor: theme.bg },
    flex: { flex: 1 },
    scroll: {
      flexGrow: 1,
      paddingHorizontal: isWideWeb ? 48 : isCompact ? 20 : 28,
      paddingTop: isWideWeb ? 32 : Platform.OS === 'web' ? 20 : 28,
      paddingBottom: isCompact ? 28 : 32,
      width: '100%',
      justifyContent: isWideWeb ? 'center' : undefined,
      maxWidth: isWideWeb ? 520 : undefined,
      alignSelf: isWideWeb ? 'center' : undefined,
    },
    topRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      marginBottom: isCompact ? 16 : 20,
    },
    badgeRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      paddingVertical: 6,
      paddingHorizontal: 10,
      borderRadius: 999,
      backgroundColor: isDark ? theme.surface2 : theme.inputBg,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: fieldBorder,
    },
    badgeText: {
      color: theme.accent,
      fontSize: 12,
      fontWeight: '700',
    },
    langBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: 999,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: fieldBorder,
      backgroundColor: isDark ? theme.surface2 : theme.inputBg,
      paddingHorizontal: 9,
      paddingVertical: 5,
    },
    langFlag: {
      width: 18,
      height: 12,
      borderRadius: 2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.inputBorder,
    },
    langText: { color: theme.textMuted, fontSize: 11, fontWeight: '600' },
    title: {
      fontSize: isWideWeb ? 34 : isCompact ? 26 : 28,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.4,
    },
    sub: {
      marginTop: 6,
      fontSize: isWideWeb ? 15 : 13,
      color: theme.textSecondary,
      fontWeight: '500',
      marginBottom: isWideWeb ? 22 : 16,
      lineHeight: 20,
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
      borderWidth: isWideWeb ? 0 : StyleSheet.hairlineWidth,
      borderColor: theme.borderSubtle,
      borderRadius: isWideWeb ? 0 : isCompact ? 14 : 16,
      padding: isWideWeb ? 0 : isCompact ? 18 : Platform.OS === 'web' ? 28 : 22,
      ...Platform.select({
        web: isWideWeb || isDark
          ? {}
          : { boxShadow: '0 12px 40px rgba(15, 23, 42, 0.08)' },
        default: isDark ? {} : { elevation: 2 },
      }),
    },
    label: { fontSize: 12, fontWeight: '600', color: theme.textMuted, marginBottom: 6 },
    inputWrap: {
      flexDirection: 'row',
      alignItems: 'center',
      backgroundColor: fieldBg,
      borderRadius: 12,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: fieldBorder,
      minHeight: isCompact ? 48 : 52,
    },
    icon: { marginLeft: 14 },
    eyeBtn: { padding: 10, marginRight: 4 },
    input: {
      flex: 1,
      paddingVertical: isCompact ? 10 : 12,
      paddingHorizontal: 10,
      fontSize: isCompact ? 15 : 16,
      color: theme.text,
      fontWeight: '500',
    },
    btn: {
      marginTop: isCompact ? 18 : 22,
      backgroundColor: theme.accent,
      borderRadius: 12,
      paddingVertical: isCompact ? 14 : 15,
      alignItems: 'center',
      minHeight: isCompact ? 48 : 52,
    },
    btnText: { color: theme.accentFg, fontSize: isCompact ? 15 : 16, fontWeight: '700' },
    forgotRow: { marginTop: 14, alignItems: 'center' },
    forgotText: { color: theme.textMuted, fontWeight: '600', fontSize: 12 },
  });
}
