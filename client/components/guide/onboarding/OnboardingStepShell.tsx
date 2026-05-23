import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInRight, FadeOutLeft } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { brand, spacing } from '../../../src/shared/theme/tokens';
import OnboardingAmbient from './OnboardingAmbient';

type Props = {
  stepIndex: number;
  totalSteps: number;
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  onSkip: () => void;
  onBack?: () => void;
  onNext: () => void;
  nextLabel?: string;
  nextDisabled?: boolean;
  showBack?: boolean;
};

export default function OnboardingStepShell({
  stepIndex,
  totalSteps,
  title,
  subtitle,
  children,
  onSkip,
  onBack,
  onNext,
  nextLabel,
  nextDisabled,
  showBack,
}: Props) {
  const insets = useSafeAreaInsets();
  const { t } = useAppUiLocale();
  const progress = (stepIndex + 1) / totalSteps;

  return (
    <View style={styles.root}>
      <OnboardingAmbient />
      <View style={[styles.inner, { paddingTop: insets.top + 8, paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.topRow}>
          {showBack && onBack ? (
            <Pressable onPress={onBack} hitSlop={12} style={({ pressed }) => [styles.textBtn, pressed && styles.pressed]}>
              <Text style={styles.textBtnLabel}>{t('guide.intro.back')}</Text>
            </Pressable>
          ) : (
            <View style={styles.textBtn} />
          )}
          <Pressable onPress={onSkip} hitSlop={12} style={({ pressed }) => [styles.textBtn, pressed && styles.pressed]}>
            <Text style={styles.skip}>{t('guide.intro.skip')}</Text>
          </Pressable>
        </View>

        <View style={styles.progressTrack}>
          <View style={[styles.progressFill, { width: `${Math.min(100, progress * 100)}%` }]} />
        </View>
        <Text style={styles.stepLabel}>
          {t('guide.intro.stepOf')
            .replace('{current}', String(stepIndex + 1))
            .replace('{total}', String(totalSteps))}
        </Text>

        <Animated.View
          key={title}
          entering={FadeInRight.duration(320)}
          exiting={FadeOutLeft.duration(200)}
          style={styles.body}
        >
          <Text style={styles.title}>{title}</Text>
          {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          <View style={styles.content}>{children}</View>
        </Animated.View>

        <Pressable
          style={({ pressed }) => [
            styles.primaryBtn,
            (nextDisabled || pressed) && { opacity: nextDisabled ? 0.45 : 0.88 },
          ]}
          onPress={onNext}
          disabled={nextDisabled}
        >
          <Text style={styles.primaryBtnText}>{nextLabel ?? t('guide.intro.continue')}</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: brand.splashBottom },
  inner: { flex: 1, paddingHorizontal: spacing.xl },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', minHeight: 36 },
  textBtn: { minWidth: 64, paddingVertical: 6 },
  textBtnLabel: { color: brand.splashMuted, fontSize: 14, fontWeight: '600' },
  skip: { color: brand.splashMuted, fontSize: 14, fontWeight: '600', textAlign: 'right' },
  pressed: { opacity: 0.75 },
  progressTrack: {
    height: 3,
    borderRadius: 2,
    backgroundColor: 'rgba(148, 163, 184, 0.25)',
    marginTop: spacing.md,
    overflow: 'hidden',
  },
  progressFill: { height: '100%', backgroundColor: brand.blue, borderRadius: 2 },
  stepLabel: {
    marginTop: spacing.sm,
    color: brand.splashMuted,
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.3,
  },
  body: { flex: 1, marginTop: spacing.lg },
  title: {
    color: brand.white,
    fontSize: 28,
    fontWeight: '800',
    letterSpacing: -0.5,
    lineHeight: 34,
  },
  subtitle: {
    marginTop: spacing.sm,
    color: brand.splashMuted,
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '500',
  },
  content: { flex: 1, marginTop: spacing.lg, minHeight: 120 },
  primaryBtn: {
    marginTop: spacing.md,
    backgroundColor: brand.blue,
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
  },
  primaryBtnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
