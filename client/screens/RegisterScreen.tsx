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
import { CircleIdSuccessModal } from '../components/register/CircleIdSuccessModal';
import { RegisterForm } from '../components/register/RegisterForm';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { setAuthSession } from '../hooks/useAuthStore';
import { registerAccount, type AuthSuccess } from '../lib/authApi';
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
  const [success, setSuccess] = useState<{ circleId: string; displayName: string; auth: AuthSuccess } | null>(
    null
  );

  const handleRegister = useCallback(
    async (body: {
      displayName: string;
      email: string;
      password: string;
      gender: 'male' | 'female' | 'other';
      country: string;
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
            <Text style={styles.screenTitle}>{t('auth.register.screenTitle')}</Text>
            <Text style={styles.screenSub}>{t('auth.register.screenSub')}</Text>
          </View>
          <RegisterForm
            onRegister={handleRegister}
            onGoSignIn={onGoSignIn}
            busy={busy}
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
      paddingHorizontal: 8,
    },
    screenTitle: {
      fontSize: 26,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.5,
      textAlign: 'center',
    },
    screenSub: {
      marginTop: 10,
      fontSize: 15,
      lineHeight: 22,
      color: theme.textSecondary,
      fontWeight: '500',
      textAlign: 'center',
      maxWidth: 400,
    },
  });
}
