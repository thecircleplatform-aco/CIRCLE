import React, { useCallback, useMemo, useState } from 'react';
import { StatusBar } from 'expo-status-bar';
import { Switch, StyleSheet, Text, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { GESTURES, ONBOARDING_STEPS } from '../../../lib/guide/guideContent';
import {
  loadPersonalizePrefs,
  markIntroCompleted,
  saveIntroStep,
  savePersonalizePrefs,
  type PersonalizePrefs,
} from '../../../lib/guide/guideStorage';
import type { GestureDef, OnboardingStepId } from '../../../lib/guide/guideTypes';
import { brand, spacing } from '../../../src/shared/theme/tokens';
import GesturePracticeArena from './GesturePracticeArena';
import OnboardingStepShell from './OnboardingStepShell';
import {
  HiddenFeaturesDemo,
  NotesCirclesDemo,
  NotificationsDemo,
  SecureDemo,
  TranslationDemo,
  VoiceAiDemo,
} from './OnboardingDemos';

type Props = {
  onComplete: () => void | Promise<void>;
  onSkipAll?: () => void | Promise<void>;
};

export default function CircleIntroductionExperience({ onComplete, onSkipAll }: Props) {
  const { t } = useAppUiLocale();
  const [stepIndex, setStepIndex] = useState(0);
  const [gestureIdx, setGestureIdx] = useState(0);
  const [prefs, setPrefs] = useState<PersonalizePrefs>({
    learnGestures: true,
    smartHints: true,
    quietNotifications: false,
  });
  const [finishing, setFinishing] = useState(false);

  const stepId = ONBOARDING_STEPS[stepIndex] as OnboardingStepId;
  const activeGesture: GestureDef | undefined = GESTURES[gestureIdx];

  React.useEffect(() => {
    void loadPersonalizePrefs().then(setPrefs);
  }, []);

  const finish = useCallback(async () => {
    setFinishing(true);
    try {
      await savePersonalizePrefs(prefs);
      await markIntroCompleted();
      await onComplete();
    } finally {
      setFinishing(false);
    }
  }, [onComplete, prefs]);

  const skipAll = useCallback(async () => {
    setFinishing(true);
    try {
      await markIntroCompleted();
      if (onSkipAll) await onSkipAll();
      else await onComplete();
    } finally {
      setFinishing(false);
    }
  }, [onComplete, onSkipAll]);

  const goNext = useCallback(async () => {
    if (stepId === 'gestures' && gestureIdx < GESTURES.length - 1) {
      setGestureIdx((g) => g + 1);
      return;
    }
    if (stepIndex >= ONBOARDING_STEPS.length - 1) {
      await finish();
      return;
    }
    const nextIdx = stepIndex + 1;
    const nextStep = ONBOARDING_STEPS[nextIdx];
    await saveIntroStep(nextStep);
    if (stepId === 'gestures') setGestureIdx(0);
    setStepIndex(nextIdx);
  }, [finish, gestureIdx, stepId, stepIndex]);

  const goBack = useCallback(() => {
    if (stepId === 'gestures' && gestureIdx > 0) {
      setGestureIdx((g) => g - 1);
      return;
    }
    if (stepIndex > 0) {
      setStepIndex((i) => i - 1);
      if (stepId === 'gestures') setGestureIdx(0);
    }
  }, [gestureIdx, stepId, stepIndex]);

  const shellProps = useMemo(() => {
    const titles: Record<OnboardingStepId, { title: string; sub?: string }> = {
      welcome: { title: t('guide.intro.welcomeTitle'), sub: t('guide.intro.welcomeSub') },
      philosophy: { title: t('guide.intro.philosophyTitle'), sub: t('guide.intro.philosophySub') },
      gestures: {
        title: activeGesture ? t(activeGesture.titleKey) : t('guide.intro.gesturesTitle'),
        sub: activeGesture ? t(activeGesture.descKey) : t('guide.intro.gesturesSub'),
      },
      translation: { title: t('guide.intro.translationTitle'), sub: t('guide.intro.translationSub') },
      voiceAi: { title: t('guide.intro.voiceAiTitle'), sub: t('guide.intro.voiceAiSub') },
      notesCircles: { title: t('guide.intro.notesCirclesTitle'), sub: t('guide.intro.notesCirclesSub') },
      secureChat: { title: t('guide.intro.secureTitle'), sub: t('guide.intro.secureSub') },
      notifications: { title: t('guide.intro.notifyTitle'), sub: t('guide.intro.notifySub') },
      hiddenFeatures: { title: t('guide.intro.hiddenTitle'), sub: t('guide.intro.hiddenSub') },
      personalize: { title: t('guide.intro.personalizeTitle'), sub: t('guide.intro.personalizeSub') },
    };
    const meta = titles[stepId];
    return {
      title: meta.title,
      subtitle: meta.sub,
      nextLabel:
        stepIndex >= ONBOARDING_STEPS.length - 1
          ? finishing
            ? t('onboarding.finishing')
            : t('guide.intro.enterCircle')
          : stepId === 'gestures' && gestureIdx < GESTURES.length - 1
            ? t('guide.intro.nextGesture')
            : t('guide.intro.continue'),
      showBack: stepIndex > 0 || (stepId === 'gestures' && gestureIdx > 0),
    };
  }, [activeGesture, finishing, gestureIdx, stepId, stepIndex, t]);

  const renderBody = () => {
    switch (stepId) {
      case 'welcome':
        return (
          <View style={styles.hero}>
            <Text style={styles.heroLogo}>○</Text>
            <Text style={styles.heroTag}>{t('guide.intro.experienceName')}</Text>
          </View>
        );
      case 'philosophy':
        return (
          <View style={styles.philosophy}>
            <Text style={styles.philosophyLine}>{t('guide.intro.philosophy1')}</Text>
            <Text style={styles.philosophyLine}>{t('guide.intro.philosophy2')}</Text>
            <Text style={styles.philosophyLineAccent}>{t('guide.intro.philosophy3')}</Text>
          </View>
        );
      case 'gestures':
        return <GesturePracticeArena active={activeGesture} />;
      case 'translation':
        return <TranslationDemo />;
      case 'voiceAi':
        return <VoiceAiDemo />;
      case 'notesCircles':
        return <NotesCirclesDemo />;
      case 'secureChat':
        return <SecureDemo />;
      case 'notifications':
        return <NotificationsDemo />;
      case 'hiddenFeatures':
        return <HiddenFeaturesDemo />;
      case 'personalize':
        return (
          <View style={styles.prefs}>
            <PrefToggle
              label={t('guide.intro.prefGestures')}
              value={prefs.learnGestures}
              onChange={(v) => setPrefs((p) => ({ ...p, learnGestures: v }))}
            />
            <PrefToggle
              label={t('guide.intro.prefHints')}
              value={prefs.smartHints}
              onChange={(v) => setPrefs((p) => ({ ...p, smartHints: v }))}
            />
            <PrefToggle
              label={t('guide.intro.prefQuiet')}
              value={prefs.quietNotifications}
              onChange={(v) => setPrefs((p) => ({ ...p, quietNotifications: v }))}
            />
          </View>
        );
      default:
        return null;
    }
  };

  return (
    <GestureHandlerRootView style={styles.flex}>
      <StatusBar style="light" />
      <OnboardingStepShell
        stepIndex={stepIndex}
        totalSteps={ONBOARDING_STEPS.length}
        title={shellProps.title}
        subtitle={shellProps.subtitle}
        onSkip={() => void skipAll()}
        onBack={shellProps.showBack ? goBack : undefined}
        onNext={() => void goNext()}
        nextLabel={shellProps.nextLabel}
        nextDisabled={finishing}
        showBack={shellProps.showBack}
      >
        {renderBody()}
      </OnboardingStepShell>
    </GestureHandlerRootView>
  );
}

function PrefToggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <View style={styles.prefRow}>
      <Text style={styles.prefLabel}>{label}</Text>
      <Switch
        value={value}
        onValueChange={onChange}
        trackColor={{ false: '#334155', true: brand.blue }}
        thumbColor="#f8fafc"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  hero: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  heroLogo: { fontSize: 88, color: brand.blue, fontWeight: '200' },
  heroTag: {
    marginTop: spacing.md,
    color: brand.splashMuted,
    fontSize: 14,
    fontWeight: '600',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  philosophy: { gap: spacing.lg, paddingTop: spacing.md },
  philosophyLine: { color: brand.splashText, fontSize: 17, lineHeight: 26, fontWeight: '500' },
  philosophyLineAccent: { color: brand.blue, fontSize: 18, lineHeight: 26, fontWeight: '700' },
  prefs: { gap: spacing.lg, paddingTop: spacing.sm },
  prefRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: 'rgba(148,163,184,0.2)',
  },
  prefLabel: { flex: 1, color: brand.white, fontSize: 15, fontWeight: '600', paddingRight: spacing.md },
});
