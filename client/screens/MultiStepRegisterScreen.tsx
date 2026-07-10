import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useState } from 'react';
import {
  Animated,
  Image,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import { CircleIdSuccessModal } from '../components/register/CircleIdSuccessModal';
import { RegisterBrandFooter } from '../components/register/RegisterBrandFooter';
import { RegisterDesktopShell, SPLIT_MIN_WIDTH } from '../components/register/RegisterDesktopShell';
import { RegisterStepSuccessBurst } from '../components/register/RegisterStepSuccessBurst';
import type { RegisterAgreementsState } from '../components/register/RegisterAgreements';
import { allAgreementsAccepted } from '../components/register/RegisterAgreements';
import { RegisterStep1NameOnly } from '../components/register/steps/RegisterStep1NameOnly';
import { RegisterStep2Country } from '../components/register/steps/RegisterStep2Country';
import { RegisterStep5Account } from '../components/register/steps/RegisterStep5Account';
import { RegisterStepAboutYou } from '../components/register/steps/RegisterStepAboutYou';
import { RegisterStepInterests } from '../components/register/steps/RegisterStepInterests';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { setAuthSession } from '../hooks/useAuthStore';
import { updateAccountProfile } from '../lib/accountCenterApi';
import { completeOnboarding, registerAccount, type AuthSuccess } from '../lib/authApi';
import { countryFlagSource } from '../lib/countries';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';
import { getOrCreateDeviceFingerprint } from '../lib/deviceFingerprint';
import { isValidSignupBirthday } from '../lib/registerBirthday';
import { MIN_REGISTER_INTERESTS, MIN_SELF_DESCRIPTION_CHARS } from '../lib/registerInterests';
import {
  playRegisterStepFailFeedback,
  playRegisterStepSuccessFeedback,
} from '../lib/registerStepFeedback';
import { spacing } from '../src/shared/theme/tokens';

type RegistrationData = {
  displayName: string;
  birthday?: string;
  age?: number;
  gender?: 'male' | 'female' | 'other';
  email: string;
  password: string;
  confirmPassword?: string;
  country: string;
  countryCode: string;
  city?: string;
  bio?: string;
  selfDescription?: string;
  interests: string[];
  agreements?: RegisterAgreementsState;
};

type Props = {
  onGoSignIn: () => void;
  onComplete: (result: AuthSuccess) => void;
};

const STEP_DEFS = [
  { id: 1, titleKey: 'auth.register.step1.title', descKey: 'auth.register.step1.desc' },
  { id: 2, titleKey: 'auth.register.step2.title', descKey: 'auth.register.step2.desc' },
  { id: 3, titleKey: 'auth.register.step3.title', descKey: 'auth.register.step3.desc' },
  { id: 4, titleKey: 'auth.register.step4.title', descKey: 'auth.register.step4.desc' },
  { id: 5, titleKey: 'auth.register.step5.title', descKey: 'auth.register.step5.desc' },
] as const;

const emailOk = (s: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s.trim());

export default function MultiStepRegisterScreen({ onGoSignIn, onComplete }: Props) {
  const { theme } = useShellTheme();
  const { t, lang, setLang } = useAppUiLocale();
  const { width } = useWindowDimensions();
  const isWideDesktop = Platform.OS === 'web' && width >= SPLIT_MIN_WIDTH;
  const styles = React.useMemo(() => makeStyles(theme, isWideDesktop), [theme, isWideDesktop]);
  const [currentStep, setCurrentStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<{ circleId: string; displayName: string; auth: AuthSuccess } | null>(null);
  const [registrationData, setRegistrationData] = useState<Partial<RegistrationData>>({ interests: [] });
  const [loadingProgress, setLoadingProgress] = useState(0);
  const [successBurst, setSuccessBurst] = useState(0);
  const [successBurstLabel, setSuccessBurstLabel] = useState('');

  const steps = React.useMemo(
    () =>
      STEP_DEFS.map((step) => ({
        id: step.id,
        title: t(step.titleKey),
        description: t(step.descKey),
      })),
    [t, lang]
  );

  const fadeAnim = React.useRef(new Animated.Value(1)).current;
  const slideAnim = React.useRef(new Animated.Value(0)).current;
  const shakeAnim = React.useRef(new Animated.Value(0)).current;

  const updateRegistrationData = useCallback((newData: Partial<RegistrationData>) => {
    setRegistrationData((prev) => ({ ...prev, ...newData }));
  }, []);

  const canProceedToStep = useCallback(
    (step: number): boolean => {
    switch (step) {
      case 1:
          return !!(
            registrationData.displayName &&
            registrationData.displayName.trim().length >= 2 &&
            registrationData.birthday &&
            isValidSignupBirthday(registrationData.birthday) &&
            registrationData.age != null &&
            registrationData.age >= 13
          );
      case 2:
          return (
            (registrationData.selfDescription?.trim().length ?? 0) >= MIN_SELF_DESCRIPTION_CHARS &&
            (registrationData.interests?.length ?? 0) >= MIN_REGISTER_INTERESTS
          );
      case 3:
          return !!registrationData.country;
      case 4:
          return true;
        case 5: {
          const agreements = registrationData.agreements;
        return !!(
          registrationData.email &&
            emailOk(registrationData.email) &&
          registrationData.password &&
            registrationData.password.length >= 8 &&
            registrationData.confirmPassword === registrationData.password &&
            agreements &&
            allAgreementsAccepted(agreements)
        );
        }
      default:
        return false;
    }
    },
    [registrationData]
  );

  const animateStep = useCallback(
    (direction: 'next' | 'back', onMid: () => void) => {
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: direction === 'next' ? -20 : 20,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        onMid();
        slideAnim.setValue(direction === 'next' ? 20 : -20);
        Animated.parallel([
          Animated.timing(fadeAnim, {
            toValue: 1,
            duration: 250,
            useNativeDriver: true,
          }),
          Animated.timing(slideAnim, {
            toValue: 0,
            duration: 250,
            useNativeDriver: true,
          }),
        ]).start();
      });
    },
    [fadeAnim, slideAnim]
  );

  const playStepSuccess = useCallback((stepTitle: string) => {
    setSuccessBurstLabel(stepTitle);
    setSuccessBurst((n) => n + 1);
    void playRegisterStepSuccessFeedback();
  }, []);

  const playStepFail = useCallback(() => {
    void playRegisterStepFailFeedback();
    shakeAnim.setValue(0);
    Animated.sequence([
      Animated.timing(shakeAnim, { toValue: 10, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -10, duration: 45, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 8, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: -8, duration: 40, useNativeDriver: true }),
      Animated.timing(shakeAnim, { toValue: 0, duration: 35, useNativeDriver: true }),
    ]).start();
  }, [shakeAnim]);

  const handleNext = useCallback(() => {
    if (!canProceedToStep(currentStep)) return;
    animateStep('next', () => setCurrentStep((prev) => Math.min(prev + 1, steps.length)));
  }, [currentStep, canProceedToStep, animateStep, steps.length]);

  const handleBack = useCallback(() => {
    if (currentStep <= 1) return;
    animateStep('back', () => setCurrentStep((prev) => Math.max(prev - 1, 1)));
  }, [currentStep, animateStep]);

  const handleRegister = useCallback(async () => {
    if (
      !registrationData.displayName?.trim() ||
      !registrationData.email ||
      !registrationData.password ||
      !registrationData.country ||
      !registrationData.birthday ||
      !isValidSignupBirthday(registrationData.birthday) ||
      registrationData.age == null ||
      registrationData.age < 13
    ) {
        return;
      }

      setBusy(true);
      setLoadingProgress(0);
      const progressInterval = setInterval(() => {
      setLoadingProgress((prev) => Math.min(prev + 15, 90));
      }, 200);

      try {
        const mobileFingerprint = await getOrCreateDeviceFingerprint();
        const r = await registerAccount({
        displayName: registrationData.displayName.trim(),
          email: registrationData.email,
          password: registrationData.password,
          gender: registrationData.gender || 'other',
          country: registrationData.country,
          age: registrationData.age,
          mobileFingerprint,
        });

      try {
        const profileBio = [registrationData.selfDescription?.trim(), registrationData.bio?.trim()]
          .filter(Boolean)
          .join('\n\n');
        await updateAccountProfile(r.userId, {
          displayName: r.displayName,
          bio: profileBio,
          gender: registrationData.gender || r.gender || 'other',
          age: registrationData.age ?? null,
          profileLocation: registrationData.city?.trim() || '',
          profileInterests: (registrationData.interests || []).join(', '),
        });
      } catch {
        /* profile enrichment is best-effort */
      }

      try {
        await completeOnboarding(r.accessToken);
      } catch {
        /* onboarding skip is best-effort */
      }

      const finalized: AuthSuccess = { ...r, needsOnboarding: false };

      await saveAuthBundle({
        userId: finalized.userId,
        displayName: finalized.displayName,
        chatId: finalized.chatId,
        accessToken: finalized.accessToken,
        refreshToken: finalized.refreshToken,
        circleId: finalized.circleId,
        email: finalized.email,
        isVerified: finalized.isVerified,
        requiresCompletion: finalized.requiresCompletion,
        needsOnboarding: false,
        avatarUrl: finalized.avatarUrl,
        gender: finalized.gender,
        country: finalized.country ?? null,
      });
      setMemoryAccessToken(finalized.accessToken);
        setAuthSession({
        userId: finalized.userId,
        displayName: finalized.displayName,
        chatId: finalized.chatId,
        circleId: finalized.circleId,
        email: finalized.email,
        isVerified: finalized.isVerified,
        accessToken: finalized.accessToken,
        requiresCompletion: finalized.requiresCompletion,
        needsOnboarding: false,
        avatarUrl: finalized.avatarUrl,
        gender: finalized.gender,
        country: finalized.country ?? null,
      });

      clearInterval(progressInterval);
      setLoadingProgress(100);
      setSuccess({ circleId: finalized.circleId, displayName: finalized.displayName, auth: finalized });
      } finally {
        clearInterval(progressInterval);
        setBusy(false);
        setLoadingProgress(0);
      }
  }, [registrationData]);

  const attemptContinue = useCallback(() => {
    if (busy) return;
    if (!canProceedToStep(currentStep)) {
      playStepFail();
      return;
    }
    const onLast = currentStep === steps.length;
    playStepSuccess(
      onLast ? t('auth.creatingAccount') : (steps[currentStep - 1]?.title ?? t('auth.register.stepComplete'))
    );
    if (onLast) {
      void handleRegister();
      return;
    }
    handleNext();
  }, [busy, canProceedToStep, currentStep, handleNext, handleRegister, playStepFail, playStepSuccess, steps, t]);

  const toggleLang = useCallback(() => {
    void setLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setLang]);

  const renderStep = () => {
    const commonProps = {
      data: registrationData,
      onUpdate: updateRegistrationData,
      busy,
    };

    switch (currentStep) {
      case 1:
        return (
          <RegisterStep1NameOnly
            {...commonProps}
            canProceed={canProceedToStep(1)}
          />
        );
      case 2:
        return <RegisterStepInterests {...commonProps} />;
      case 3:
        return <RegisterStep2Country {...commonProps} />;
      case 4:
        return <RegisterStepAboutYou {...commonProps} />;
      case 5:
        return <RegisterStep5Account {...commonProps} />;
      default:
        return (
          <RegisterStep1NameOnly
            {...commonProps}
            canProceed={canProceedToStep(1)}
          />
        );
    }
  };

  const currentStepInfo = steps[currentStep - 1];
  const isLastStep = currentStep === steps.length;

  const formContent = (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      {!isWideDesktop ? <AnimatedAuthGrid /> : null}

      <View style={styles.compactHeader}>
        <Pressable style={styles.langCorner} onPress={toggleLang} hitSlop={12}>
            <Image source={countryFlagSource('CN')} style={styles.langFlag} resizeMode="cover" />
          <Text style={styles.langTextShort}>
              {lang === 'zh' ? t('auth.switchToEnglish') : t('auth.switchToChinese')}
            </Text>
          </Pressable>

        <View style={styles.stepMeta}>
          <View style={styles.dotRow}>
            {steps.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.stepDot,
                  index < currentStep && styles.stepDotDone,
                  index === currentStep - 1 && styles.stepDotActive,
                ]}
              />
            ))}
          </View>
          <Text style={styles.stepFraction}>
            {currentStep}/{steps.length}
          </Text>
          {!isWideDesktop ? (
            <Text style={styles.stepTitleMini} numberOfLines={1}>
              {currentStepInfo.title}
            </Text>
          ) : null}
        </View>
      </View>

      <KeyboardAvoidingView
        style={styles.contentContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {isWideDesktop ? (
            <View style={styles.formStepHead}>
              <Text style={styles.formStepTitle}>{currentStepInfo.title}</Text>
              <Text style={styles.formStepSub}>{currentStepInfo.description}</Text>
            </View>
          ) : null}
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }, { translateX: shakeAnim }],
            }}
          >
            {renderStep()}
          </Animated.View>

          {busy ? (
            <View style={styles.loadingOverlay}>
              <View style={styles.loadingCard}>
                <Text style={styles.loadingText}>{t('auth.creatingAccount')}</Text>
                <View style={styles.progressBarContainer}>
                  <Animated.View
                    style={[styles.progressBarFill, { width: `${loadingProgress}%` }]}
                  />
                </View>
                <Text style={styles.loadingPercent}>{loadingProgress}%</Text>
              </View>
            </View>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>

      <View style={styles.stickyFooter}>
        <View style={styles.footerNav}>
        <Pressable
            style={[styles.navButton, styles.backButton]}
            onPress={currentStep === 1 ? onGoSignIn : handleBack}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={currentStep === 1 ? t('auth.passwordReset.backToSignIn') : t('auth.register.back')}
          >
            <ChevronLeft size={20} color={theme.textSecondary} />
            <Text style={[styles.navButtonText, styles.backButtonText]}>
              {currentStep === 1 ? t('auth.passwordReset.backToSignIn') : t('auth.register.back')}
            </Text>
        </Pressable>

        <Pressable
          style={[
              styles.navButton,
            styles.nextButton,
              !canProceedToStep(currentStep) && styles.nextButtonMuted,
            ]}
            onPress={attemptContinue}
            disabled={busy}
            accessibilityRole="button"
            accessibilityLabel={isLastStep ? t('auth.createAccount') : t('auth.register.continue')}
          >
            <Text style={[styles.nextButtonText, !canProceedToStep(currentStep) && styles.nextButtonTextMuted]}>
              {isLastStep ? t('auth.createAccount') : t('auth.register.continue')}
            </Text>
            {!isLastStep ? (
              <ChevronRight size={20} color={canProceedToStep(currentStep) ? theme.accentFg : theme.textMuted} />
            ) : null}
        </Pressable>
        </View>
        {!isWideDesktop ? <RegisterBrandFooter /> : null}
      </View>

      <RegisterStepSuccessBurst trigger={successBurst} label={successBurstLabel} />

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

  return (
    <RegisterDesktopShell currentStep={currentStep} steps={steps}>
      {formContent}
    </RegisterDesktopShell>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme'], isWideDesktop: boolean) {
  const isWeb = Platform.OS === 'web';
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: isWideDesktop ? theme.surface : theme.bg,
    },
    contentContainer: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: isWideDesktop ? 28 : isWeb ? spacing.lg : spacing.xl,
      paddingTop: isWideDesktop ? 18 : 4,
      paddingBottom: isWideDesktop ? 24 : 100,
      flexGrow: 1,
      width: '100%',
      maxWidth: isWideDesktop ? 820 : undefined,
      alignSelf: isWideDesktop ? 'center' : undefined,
    },
    compactHeader: {
      paddingHorizontal: isWideDesktop ? 20 : isWeb ? 16 : 20,
      paddingTop: isWideDesktop ? 8 : 10,
      paddingBottom: 8,
      paddingRight: 88,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.border,
      backgroundColor: theme.surface,
      zIndex: 2,
    },
    langCorner: {
      position: 'absolute',
      top: isWideDesktop ? 8 : 10,
      right: isWideDesktop ? 16 : 12,
      zIndex: 3,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 6,
      borderRadius: 999,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.inputBg,
      paddingHorizontal: 10,
      paddingVertical: 6,
    },
    langFlag: {
      width: 18,
      height: 13,
      borderRadius: 2,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.inputBorder,
    },
    langTextShort: {
      color: theme.textSecondary,
      fontSize: 11,
      fontWeight: '800',
    },
    stepMeta: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      flexWrap: 'wrap',
    },
    dotRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
    },
    stepDot: {
      width: 7,
      height: 7,
      borderRadius: 999,
      backgroundColor: theme.border,
    },
    stepDotDone: {
      backgroundColor: theme.accent,
    },
    stepDotActive: {
      width: 9,
      height: 9,
      backgroundColor: theme.accent,
    },
    stepFraction: {
      fontSize: 13,
      fontWeight: '800',
      color: theme.textSecondary,
      letterSpacing: 0.2,
    },
    stepTitleMini: {
      flex: 1,
      fontSize: 13,
      fontWeight: '700',
      color: theme.text,
      letterSpacing: -0.2,
    },
    formStepHead: {
      marginBottom: 18,
      gap: 5,
    },
    formStepTitle: {
      fontSize: 24,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.4,
    },
    formStepSub: {
      fontSize: 14,
      color: theme.textMuted,
      fontWeight: '500',
    },
    stickyFooter: {
      paddingHorizontal: isWideDesktop ? 20 : isWeb ? 16 : 20,
      paddingTop: 12,
      paddingBottom: isWideDesktop ? 14 : isWeb ? 10 : 14,
      backgroundColor: theme.surface,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      zIndex: 2,
      ...Platform.select({
        ios: {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 8,
        },
        android: { elevation: 4 },
      }),
    },
    footerNav: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      marginBottom: 4,
    },
    navButton: {
      flex: 1,
      minHeight: 52,
      borderRadius: 12,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 6,
      paddingHorizontal: 16,
    },
    navButtonText: {
      fontSize: 15,
      fontWeight: '700',
    },
    backButton: {
      backgroundColor: theme.inputBg,
      borderWidth: 1,
      borderColor: theme.border,
      flex: 0.85,
    },
    backButtonText: {
      color: theme.textSecondary,
    },
    navTextMuted: {
      color: theme.textMuted,
    },
    nextButton: {
      backgroundColor: theme.accent,
      flex: 1.15,
    },
    nextButtonMuted: {
      backgroundColor: theme.inputBg,
      borderWidth: 1,
      borderColor: theme.border,
    },
    nextButtonText: {
      color: theme.accentFg,
      fontSize: 15,
      fontWeight: '800',
    },
    nextButtonTextMuted: {
      color: theme.textMuted,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    loadingOverlay: {
      position: 'absolute',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: theme.mode === 'dark' ? 'rgba(2, 6, 23, 0.72)' : 'rgba(15, 23, 42, 0.45)',
      alignItems: 'center',
      justifyContent: 'center',
    },
    loadingCard: {
      backgroundColor: theme.surface,
      borderRadius: 16,
      padding: 24,
      alignItems: 'center',
      width: '80%',
      maxWidth: 320,
    },
    loadingText: {
      fontSize: 16,
      fontWeight: '600',
      color: theme.text,
      marginBottom: 16,
    },
    progressBarContainer: {
      width: '100%',
      height: 8,
      backgroundColor: theme.inputBg,
      borderRadius: 4,
      overflow: 'hidden',
      marginBottom: 8,
    },
    progressBarFill: {
      height: '100%',
      backgroundColor: theme.accent,
      borderRadius: 4,
    },
    loadingPercent: {
      fontSize: 14,
      fontWeight: '600',
      color: theme.textSecondary,
    },
  });
}
