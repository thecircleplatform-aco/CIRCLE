import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import CircleLogo from '../components/CircleLogo';
import { CircleIdSuccessModal } from '../components/register/CircleIdSuccessModal';
import { RegisterForm } from '../components/register/RegisterForm';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { setAuthSession } from '../hooks/useAuthStore';
import { getHumanCheckChallenge, registerAccount, type AuthSuccess, type HumanCheckChallenge } from '../lib/authApi';
import { countryFlagSource } from '../lib/countries';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';
import { getOrCreateDeviceFingerprint } from '../lib/deviceFingerprint';

type Props = {
  onGoSignIn: () => void;
  onComplete: (result: AuthSuccess) => void;
};

export default function RegisterScreen({ onGoSignIn, onComplete }: Props) {
  const { theme } = useShellTheme();
  const { t, lang, setLang } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
  const [busy, setBusy] = useState(false);
  const [humanCheck, setHumanCheck] = useState<HumanCheckChallenge | null>(null);
  const [humanCheckLoading, setHumanCheckLoading] = useState(false);
  const [humanCheckError, setHumanCheckError] = useState<string | null>(null);
  const [success, setSuccess] = useState<{ circleId: string; displayName: string; auth: AuthSuccess } | null>(
    null
  );

  const loadHumanCheck = useCallback(async () => {
    setHumanCheckLoading(true);
    setHumanCheckError(null);
    try {
      const next = await getHumanCheckChallenge();
      setHumanCheck(next);
    } catch (e) {
      setHumanCheck(null);
      const msg = e instanceof Error ? e.message : String(e);
      setHumanCheckError(msg || 'Could not load human check.');
    } finally {
      setHumanCheckLoading(false);
    }
  }, []);

  React.useEffect(() => {
    void loadHumanCheck();
  }, [loadHumanCheck]);

  const handleRegister = useCallback(
    async (body: {
      displayName: string;
      email: string;
      password: string;
      gender: 'male' | 'female' | 'other';
      country: string;
      humanCheckId: string;
      humanCheckAnswer: string;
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
            <Pressable style={styles.langBtn} onPress={toggleLang} hitSlop={10}>
              <Image source={countryFlagSource('CN')} style={styles.langFlag} resizeMode="cover" />
              <Text style={styles.langText}>
                {lang === 'zh' ? t('auth.switchToEnglish') : t('auth.switchToChinese')}
              </Text>
            </Pressable>
          </View>
          <View style={styles.heroBlock}>
            <View style={styles.heroLogoWrap}>
              <CircleLogo size={52} strokeWidth={5} />
            </View>
            <Text style={styles.hero}>Circle</Text>
            <Text style={styles.heroTag}>{t('auth.register.heroTag')}</Text>
          </View>
          <RegisterForm
            onRegister={handleRegister}
            onGoSignIn={onGoSignIn}
            busy={busy}
            humanCheck={humanCheck}
            humanCheckLoading={humanCheckLoading}
            humanCheckError={humanCheckError}
            onReloadHumanCheck={loadHumanCheck}
          />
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

function makeStyles(theme: {
  bg: string;
  text: string;
  textSecondary: string;
  border: string;
  inputBg: string;
  inputBorder: string;
}) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.bg,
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
    topRow: {
      alignItems: 'flex-end',
      marginBottom: 10,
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
    heroBlock: {
      marginBottom: 22,
      alignItems: 'center',
    },
    heroLogoWrap: {
      marginBottom: 10,
    },
    hero: {
      fontSize: 40,
      fontWeight: '900',
      color: theme.text,
      letterSpacing: -1.2,
    },
    heroTag: {
      marginTop: 8,
      fontSize: 15,
      color: theme.textSecondary,
      fontWeight: '500',
    },
  });
}
