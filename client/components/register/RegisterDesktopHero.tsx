import React, { useEffect, useMemo } from 'react';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BRAND_APP_ICON, BRAND_MASCOT } from '../../lib/brandAssets';
import { RegisterAnimatedStepDot } from './RegisterAnimatedStepDot';

type StepInfo = { id: number; title: string; description: string };

type Props = {
  currentStep: number;
  steps: StepInfo[];
};

const FEATURE_KEYS = [
  'auth.register.hero.feature1',
  'auth.register.hero.feature2',
  'auth.register.hero.feature3',
] as const;

export function RegisterDesktopHero({ currentStep, steps }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const styles = useMemo(() => makeStyles(theme), [theme]);
  const float = useSharedValue(0);

  useEffect(() => {
    float.value = withRepeat(
      withTiming(1, { duration: 4200, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
  }, [float]);

  const mascotAnim = useAnimatedStyle(() => ({
    transform: [{ translateY: -6 * float.value }],
  }));

  const orbAnim = useAnimatedStyle(() => ({
    transform: [
      { translateX: 10 * float.value },
      { translateY: 5 * (1 - float.value) },
    ],
  }));

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
      <View style={styles.root}>
        <Animated.View style={[styles.orbA, orbAnim]} pointerEvents="none" />
        <Animated.View style={[styles.orbB, orbAnim]} pointerEvents="none" />

        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          <View style={styles.brandRow}>
            <Image source={BRAND_APP_ICON} style={styles.logo} resizeMode="contain" />
            <View style={styles.brandTextWrap}>
              <Text style={styles.brandTitle}>{t('auth.register.hero.brandTitle')}</Text>
              <Text style={styles.brandSub}>{t('auth.register.hero.brandSub')}</Text>
            </View>
          </View>

          <Animated.View style={[styles.mascotWrap, mascotAnim]}>
            <View style={styles.mascotRing}>
              <Image source={BRAND_MASCOT} style={styles.mascot} resizeMode="contain" />
            </View>
          </Animated.View>

          <Text style={styles.headline}>{t('auth.register.hero.headline')}</Text>
          <Text style={styles.lead}>{t('auth.register.hero.lead')}</Text>

          <View style={styles.stepList}>
            {steps.map((step) => {
              const done = step.id < currentStep;
              const activeStep = step.id === currentStep;
              return (
                <View key={step.id} style={[styles.stepRow, activeStep && styles.stepRowActive]}>
                  <RegisterAnimatedStepDot done={done} active={activeStep} stepNumber={step.id} />
                  <View style={styles.stepTextWrap}>
                    <Text style={[styles.stepTitle, done && styles.stepTitleDone, activeStep && styles.stepTitleActive]}>
                      {step.title}
                    </Text>
                    <Text style={styles.stepDesc} numberOfLines={2}>
                      {step.description}
                    </Text>
                  </View>
                </View>
              );
            })}
          </View>

          <View style={styles.features}>
            {FEATURE_KEYS.map((key) => (
              <View key={key} style={styles.featureRow}>
                <View style={styles.featureDot} />
                <Text style={styles.featureText}>{t(key)}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </SafeAreaView>
  );
}

function makeStyles(theme: ReturnType<typeof useShellTheme>['theme']) {
  return StyleSheet.create({
    safe: {
      flex: 1,
      backgroundColor: theme.mode === 'dark' ? '#0b1220' : '#f0f9ff',
    },
    root: {
      flex: 1,
      overflow: 'hidden',
    },
    scroll: { flex: 1 },
    scrollContent: {
      paddingHorizontal: 28,
      paddingTop: 12,
      paddingBottom: 28,
      gap: 14,
    },
    orbA: {
      position: 'absolute',
      width: 220,
      height: 220,
      borderRadius: 110,
      backgroundColor: 'rgba(34, 158, 217, 0.16)',
      top: 20,
      left: -70,
    },
    orbB: {
      position: 'absolute',
      width: 180,
      height: 180,
      borderRadius: 90,
      backgroundColor: 'rgba(100, 116, 139, 0.1)',
      bottom: 40,
      right: -40,
    },
    brandRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      zIndex: 1,
    },
    brandTextWrap: { flex: 1 },
    logo: { width: 36, height: 36, borderRadius: 9 },
    brandTitle: {
      fontSize: 17,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.3,
    },
    brandSub: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
      marginTop: 2,
    },
    mascotWrap: {
      alignSelf: 'center',
      zIndex: 1,
    },
    mascotRing: {
      width: 96,
      height: 96,
      borderRadius: 48,
      backgroundColor: 'rgba(34, 158, 217, 0.12)',
      alignItems: 'center',
      justifyContent: 'center',
      borderWidth: 2,
      borderColor: 'rgba(34, 158, 217, 0.2)',
    },
    mascot: {
      width: 72,
      height: 72,
    },
    headline: {
      fontSize: 24,
      fontWeight: '800',
      color: theme.text,
      letterSpacing: -0.5,
      textAlign: 'center',
      zIndex: 1,
    },
    lead: {
      fontSize: 13,
      lineHeight: 19,
      color: theme.textSecondary,
      fontWeight: '500',
      textAlign: 'center',
      zIndex: 1,
    },
    stepList: { gap: 8, zIndex: 1, marginTop: 4 },
    stepRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      paddingVertical: 8,
      paddingHorizontal: 10,
      borderRadius: 12,
    },
    stepRowActive: {
      backgroundColor: theme.accentSoft,
      borderWidth: 1,
      borderColor: 'rgba(34, 158, 217, 0.22)',
    },
    stepTextWrap: { flex: 1, paddingTop: 2 },
    stepTitle: {
      fontSize: 13,
      fontWeight: '700',
      color: theme.textMuted,
    },
    stepTitleDone: {
      color: theme.textSecondary,
      textDecorationLine: 'line-through',
      textDecorationColor: theme.textMuted,
    },
    stepTitleActive: {
      color: theme.text,
      textDecorationLine: 'none',
    },
    stepDesc: {
      fontSize: 11,
      color: theme.textMuted,
      marginTop: 2,
      lineHeight: 15,
    },
    features: {
      gap: 8,
      paddingTop: 12,
      marginTop: 4,
      borderTopWidth: 1,
      borderTopColor: theme.border,
      zIndex: 1,
    },
    featureRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    featureDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: theme.accent,
    },
    featureText: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textSecondary,
      flex: 1,
    },
  });
}
