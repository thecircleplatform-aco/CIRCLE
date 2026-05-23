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
  View,
} from 'react-native';
import { ChevronLeft, ChevronRight } from 'lucide-react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { AnimatedAuthGrid } from '../components/AnimatedAuthGrid';
import { CircleIdSuccessModal } from '../components/register/CircleIdSuccessModal';
import { RegisterStep1NameOnly } from '../components/register/steps/RegisterStep1NameOnly';
import { RegisterStep2GenderOnly } from '../components/register/steps/RegisterStep2GenderOnly';
import { RegisterStep3AgeOnly } from '../components/register/steps/RegisterStep3AgeOnly';
import { RegisterStep2Country } from '../components/register/steps/RegisterStep2Country';
import { RegisterStep3Languages } from '../components/register/steps/RegisterStep3Languages';
import { RegisterStep4Location } from '../components/register/steps/RegisterStep4Location';
import { RegisterStep5Account } from '../components/register/steps/RegisterStep5Account';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { setAuthSession } from '../hooks/useAuthStore';
import { registerAccount, type AuthSuccess } from '../lib/authApi';
import { countryFlagSource } from '../lib/countries';
import { saveAuthBundle, setMemoryAccessToken } from '../lib/circleSession';
import { getOrCreateDeviceFingerprint } from '../lib/deviceFingerprint';
import { radius, spacing } from '../src/shared/theme/tokens';

type RegistrationData = {
  displayName: string;
  age: number;
  gender: 'male' | 'female' | 'other';
  email: string;
  password: string;
  country: string;
  countryCode: string;
  nativeLanguage: string;
  learningLanguages: Array<{ code: string; name: string; proficiency: string }>;
  city: string;
  timezone: string;
  bio: string;
  interests: string[];
};

type Props = {
  onGoSignIn: () => void;
  onComplete: (result: AuthSuccess) => void;
};

const STEPS = [
  { id: 1, title: 'Your Name', description: 'What should we call you?' },
  { id: 2, title: 'Your Gender', description: 'How do you identify?' },
  { id: 3, title: 'Your Age', description: 'How old are you?' },
  { id: 4, title: 'Your Country', description: 'Where are you from?' },
  { id: 5, title: 'Languages', description: 'What languages do you speak?' },
  { id: 6, title: 'Location', description: 'Where do you live?' },
  { id: 7, title: 'Account Setup', description: 'Create your account' },
];

export default function MultiStepRegisterScreen({ onGoSignIn, onComplete }: Props) {
  const { theme } = useShellTheme();
  const { t, lang, setLang } = useAppUiLocale();
  const styles = React.useMemo(() => makeStyles(theme), [theme]);
  const [currentStep, setCurrentStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [success, setSuccess] = useState<{ circleId: string; displayName: string; auth: AuthSuccess } | null>(null);
  const [registrationData, setRegistrationData] = useState<Partial<RegistrationData>>({});
  const [loadingProgress, setLoadingProgress] = useState(0);

  // Animation for step transitions
  const fadeAnim = React.useRef(new Animated.Value(1)).current;
  const slideAnim = React.useRef(new Animated.Value(0)).current;

  const updateRegistrationData = useCallback((newData: Partial<RegistrationData>) => {
    setRegistrationData(prev => ({ ...prev, ...newData }));
  }, []);

  const canProceedToStep = useCallback((step: number): boolean => {
    switch (step) {
      case 1:
        return !!(registrationData.displayName && registrationData.displayName.trim().length >= 2);
      case 2:
        return !!registrationData.gender;
      case 3:
        return !!(registrationData.age && registrationData.age >= 13 && registrationData.age <= 120);
      case 4:
        return !!registrationData.country;
      case 5:
        return !!(registrationData.nativeLanguage && registrationData.learningLanguages?.length);
      case 6:
        return !!(registrationData.city && registrationData.timezone);
      case 7:
        return !!(
          registrationData.email &&
          registrationData.password &&
          (registrationData as any).confirmPassword === registrationData.password
        );
      default:
        return false;
    }
  }, [registrationData]);

  const handleNext = useCallback(() => {
    if (canProceedToStep(currentStep)) {
      // Animate out
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: -20,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setCurrentStep(prev => Math.min(prev + 1, STEPS.length));
        // Animate in
        slideAnim.setValue(20);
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
    }
  }, [currentStep, canProceedToStep, fadeAnim, slideAnim]);

  const handleBack = useCallback(() => {
    if (currentStep > 1) {
      // Animate out
      Animated.parallel([
        Animated.timing(fadeAnim, {
          toValue: 0,
          duration: 200,
          useNativeDriver: true,
        }),
        Animated.timing(slideAnim, {
          toValue: 20,
          duration: 200,
          useNativeDriver: true,
        }),
      ]).start(() => {
        setCurrentStep(prev => Math.max(prev - 1, 1));
        // Animate in
        slideAnim.setValue(-20);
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
    }
  }, [currentStep, fadeAnim, slideAnim]);

  const handleRegister = useCallback(
    async () => {
      if (!registrationData.displayName || !registrationData.email || !registrationData.password || !registrationData.country) {
        return;
      }

      setBusy(true);
      setLoadingProgress(0);

      // Simulate loading progress
      const progressInterval = setInterval(() => {
        setLoadingProgress(prev => Math.min(prev + 20, 90));
      }, 200);

      try {
        const mobileFingerprint = await getOrCreateDeviceFingerprint();
        const r = await registerAccount({
          displayName: registrationData.displayName,
          email: registrationData.email,
          password: registrationData.password,
          gender: registrationData.gender || 'other',
          country: registrationData.country,
          mobileFingerprint,
        });

        clearInterval(progressInterval);
        setLoadingProgress(100);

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
        clearInterval(progressInterval);
        setBusy(false);
        setLoadingProgress(0);
      }
    },
    [registrationData]
  );

  const toggleLang = useCallback(() => {
    void setLang(lang === 'zh' ? 'en' : 'zh');
  }, [lang, setLang]);

  const renderStep = () => {
    const commonProps = {
      data: registrationData,
      onUpdate: updateRegistrationData,
      busy,
      canProceed: canProceedToStep(currentStep),
      onNext: handleNext,
      onBack: handleBack,
    };

    switch (currentStep) {
      case 1:
        return <RegisterStep1NameOnly {...commonProps} />;
      case 2:
        return <RegisterStep2GenderOnly {...commonProps} />;
      case 3:
        return <RegisterStep3AgeOnly {...commonProps} />;
      case 4:
        return <RegisterStep2Country {...commonProps} />;
      case 5:
        return <RegisterStep3Languages {...commonProps} />;
      case 6:
        return <RegisterStep4Location {...commonProps} />;
      case 7:
        return <RegisterStep5Account {...commonProps} onRegister={handleRegister} />;
      default:
        return <RegisterStep1NameOnly {...commonProps} />;
    }
  };

  const currentStepInfo = STEPS[currentStep - 1];

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <StatusBar style={theme.mode === 'dark' ? 'light' : 'dark'} />
      <AnimatedAuthGrid />
      
      {/* Sticky Header */}
      <View style={styles.stickyHeader}>
        <View style={styles.headerTop}>
          <Pressable style={styles.langBtn} onPress={toggleLang} hitSlop={10}>
            <Image source={countryFlagSource('CN')} style={styles.langFlag} resizeMode="cover" />
            <Text style={styles.langText}>
              {lang === 'zh' ? t('auth.switchToEnglish') : t('auth.switchToChinese')}
            </Text>
          </Pressable>
          <View style={styles.stepBadge}>
            <Text style={styles.stepBadgeText}>Step {currentStep} of {STEPS.length}</Text>
          </View>
        </View>
        
        <View style={styles.progressContainer}>
          <View style={styles.progressBar}>
            {STEPS.map((_, index) => (
              <View
                key={index}
                style={[
                  styles.progressSegment,
                  index < currentStep - 1 && styles.progressSegmentCompleted,
                  index === currentStep - 1 && styles.progressSegmentActive,
                ]}
              />
            ))}
          </View>
        </View>

        <View style={styles.heroBlock}>
          <Text style={styles.screenTitle}>{currentStepInfo.title}</Text>
          <Text style={styles.screenSub}>{currentStepInfo.description}</Text>
        </View>
      </View>

      {/* Scrollable Content */}
      <KeyboardAvoidingView
        style={styles.contentContainer}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View
            style={{
              opacity: fadeAnim,
              transform: [{ translateY: slideAnim }],
            }}
          >
            {renderStep()}
          </Animated.View>

          {busy && (
            <View style={styles.loadingOverlay}>
              <View style={styles.loadingCard}>
                <Text style={styles.loadingText}>Creating your account...</Text>
                <View style={styles.progressBarContainer}>
                  <Animated.View
                    style={[
                      styles.progressBarFill,
                      { width: `${loadingProgress}%` },
                    ]}
                  />
                </View>
                <Text style={styles.loadingPercent}>{loadingProgress}%</Text>
              </View>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Sticky Footer */}
      <View style={styles.stickyFooter}>
        <Pressable
          style={[
            styles.navIconButton,
            styles.backButton,
            currentStep === 1 && styles.buttonDisabled,
          ]}
          onPress={handleBack}
          disabled={currentStep === 1 || busy}
        >
          <ChevronLeft
            size={24}
            color={currentStep === 1 ? theme.textMuted : theme.textSecondary}
          />
        </Pressable>

        <Pressable
          style={[
            styles.navIconButton,
            styles.nextButton,
            !canProceedToStep(currentStep) && styles.buttonDisabled,
          ]}
          onPress={currentStep === STEPS.length ? () => void handleRegister() : handleNext}
          disabled={!canProceedToStep(currentStep) || busy}
        >
          <ChevronRight size={24} color={theme.accentFg} />
        </Pressable>
      </View>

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

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.bg,
    },
    contentContainer: {
      flex: 1,
    },
    scrollContent: {
      paddingHorizontal: spacing.xl,
      paddingBottom: 100,
      minHeight: '100%',
    },
    // Sticky Header Styles
    stickyHeader: {
      backgroundColor: theme.surface,
      borderBottomWidth: 1,
      borderBottomColor: theme.border,
      ...Platform.select({
        ios: {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: 2 },
          shadowOpacity: 0.1,
          shadowRadius: 8,
        },
        android: {
          elevation: 4,
        },
      }),
    },
    headerTop: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 12,
    },
    langBtn: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      borderRadius: 20,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.inputBg,
      paddingHorizontal: 12,
      paddingVertical: 8,
    },
    langFlag: {
      width: 20,
      height: 14,
      borderRadius: 3,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: theme.inputBorder,
    },
    langText: {
      color: theme.textSecondary,
      fontSize: 13,
      fontWeight: '700',
    },
    stepBadge: {
      backgroundColor: theme.accent,
      paddingHorizontal: 12,
      paddingVertical: 6,
      borderRadius: 16,
    },
    stepBadgeText: {
      color: theme.accentFg,
      fontSize: 12,
      fontWeight: '700',
    },
    progressContainer: {
      paddingHorizontal: 20,
      paddingVertical: 12,
      backgroundColor: theme.inputBg,
    },
    progressBar: {
      flexDirection: 'row',
      height: 4,
      backgroundColor: theme.border,
      borderRadius: 2,
      marginBottom: 8,
      overflow: 'hidden',
    },
    progressSegment: {
      flex: 1,
      marginHorizontal: 1,
      backgroundColor: theme.border,
      borderRadius: 2,
    },
    progressSegmentCompleted: {
      backgroundColor: theme.accent,
    },
    progressSegmentActive: {
      backgroundColor: theme.accent,
    },
    progressText: {
      fontSize: 12,
      color: theme.textSecondary,
      fontWeight: '600',
      textAlign: 'center',
    },
    heroBlock: {
      paddingHorizontal: 20,
      paddingVertical: 16,
      backgroundColor: theme.surface,
    },
    screenTitle: {
      fontSize: 26,
      fontWeight: '800',
      color: theme.text,
      marginBottom: spacing.xs,
      letterSpacing: -0.5,
    },
    screenSub: {
      fontSize: 14,
      color: theme.textSecondary,
      fontWeight: '500',
    },
    // Sticky Footer Styles
    stickyFooter: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      paddingHorizontal: 20,
      paddingVertical: 16,
      backgroundColor: theme.surface,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      ...Platform.select({
        ios: {
          shadowColor: '#000',
          shadowOffset: { width: 0, height: -2 },
          shadowOpacity: 0.1,
          shadowRadius: 8,
        },
        android: {
          elevation: 4,
        },
      }),
    },
    navIconButton: {
      width: 52,
      height: 52,
      borderRadius: radius.md,
      alignItems: 'center',
      justifyContent: 'center',
    },
    backButton: {
      backgroundColor: theme.inputBg,
      borderWidth: 1,
      borderColor: theme.border,
    },
    nextButton: {
      backgroundColor: theme.accent,
    },
    buttonDisabled: {
      opacity: 0.45,
    },
    // Loading Styles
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
