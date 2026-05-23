import * as Haptics from 'expo-haptics';
import React, { useCallback, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useAppUiLocale } from '../../../contexts/AppUiLocaleContext';
import { brand, radius, spacing } from '../../../src/shared/theme/tokens';
import type { GestureDef } from '../../../lib/guide/guideTypes';

type Props = {
  active?: GestureDef;
  onPracticeSuccess?: (gestureId: string) => void;
};

export default function GesturePracticeArena({ active, onPracticeSuccess }: Props) {
  const { t } = useAppUiLocale();
  const [feedback, setFeedback] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const scale = useSharedValue(1);
  const swipeX = useSharedValue(0);
  const tapCountRef = useRef(0);
  const tapTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const bump = useCallback(() => {
    scale.value = withSequence(withSpring(1.04), withSpring(1));
    if (Platform.OS !== 'web') {
      void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  }, [scale]);

  const celebrate = useCallback(
    (msgKey: string) => {
      setSuccess(true);
      setFeedback(t(msgKey));
      bump();
      if (active) onPracticeSuccess?.(active.id);
    },
    [active, bump, onPracticeSuccess, t]
  );

  const resetTapCounter = useCallback(() => {
    tapCountRef.current = 0;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = null;
  }, []);

  const registerTap = useCallback(() => {
    if (!active) return;
    tapCountRef.current += 1;
    if (tapTimerRef.current) clearTimeout(tapTimerRef.current);
    tapTimerRef.current = setTimeout(() => {
      const n = tapCountRef.current;
      resetTapCounter();
      if (active.practiceType === 'doubleTap' && n === 2) celebrate('guide.practice.reactDone');
      else if (active.practiceType === 'tripleTap' && n === 3) celebrate('guide.practice.translateDone');
      else if (active.practiceType === 'longPress' && n === 1) {
        /* long press handled separately */
      } else if (n === 1 && active.practiceType !== 'doubleTap' && active.practiceType !== 'tripleTap') {
        setFeedback(t('guide.practice.tryAgain'));
      } else if (n > 0) {
        setFeedback(t('guide.practice.tryAgain'));
      }
    }, 320);
  }, [active, celebrate, resetTapCounter, t]);

  const pan = Gesture.Pan()
    .onUpdate((e) => {
      swipeX.value = e.translationX;
    })
    .onEnd((e) => {
      if (active?.practiceType === 'swipe' && e.translationX < -48) {
        celebrate('guide.practice.replyDone');
      }
      swipeX.value = withTiming(0, { duration: 220 });
    });

  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }, { translateX: swipeX.value * 0.35 }],
  }));

  const hint =
    active?.practiceType === 'doubleTap'
      ? t('guide.practice.hintDoubleTap')
      : active?.practiceType === 'swipe'
        ? t('guide.practice.hintSwipe')
        : active?.practiceType === 'tripleTap'
          ? t('guide.practice.hintTripleTap')
          : active?.practiceType === 'longPress'
            ? t('guide.practice.hintLongPress')
            : active?.practiceType === 'holdVoice'
              ? t('guide.practice.hintHoldVoice')
              : active?.practiceType === 'pinch'
                ? t('guide.practice.hintPinch')
                : t('guide.practice.hintSelect');

  return (
    <View style={styles.wrap}>
      <Text style={styles.hint}>{hint}</Text>
      <GestureDetector gesture={pan}>
        <Animated.View style={[styles.bubble, bubbleStyle]}>
          <Pressable
            style={styles.bubbleInner}
            onPress={registerTap}
            onPressIn={() => {
              if (active?.practiceType !== 'longPress' && active?.practiceType !== 'holdVoice') return;
              longPressTimerRef.current = setTimeout(() => {
                if (active.practiceType === 'longPress') celebrate('guide.practice.actionsDone');
                if (active.practiceType === 'holdVoice') celebrate('guide.practice.voiceDone');
              }, 520);
            }}
            onPressOut={() => {
              if (longPressTimerRef.current) clearTimeout(longPressTimerRef.current);
            }}
          >
            <Text style={styles.bubbleText}>{t('guide.practice.demoMessage')}</Text>
            <Text style={styles.bubbleMeta}>Circle · now</Text>
          </Pressable>
        </Animated.View>
      </GestureDetector>
      {active?.practiceType === 'pinch' ? (
        <Pressable
          style={styles.pinchBtn}
          onPress={() => celebrate('guide.practice.fullscreenDone')}
        >
          <Text style={styles.pinchBtnText}>{t('guide.practice.simulatePinch')}</Text>
        </Pressable>
      ) : null}
      {feedback ? (
        <Animated.Text entering={FadeIn.duration(200)} style={[styles.feedback, success && styles.feedbackOk]}>
          {feedback}
        </Animated.Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center' },
  hint: { color: brand.splashMuted, fontSize: 13, fontWeight: '600', marginBottom: spacing.md, textAlign: 'center' },
  bubble: {
    alignSelf: 'center',
    maxWidth: '92%',
    borderRadius: radius.lg,
    backgroundColor: 'rgba(34, 158, 217, 0.22)',
    borderWidth: 1,
    borderColor: 'rgba(34, 158, 217, 0.45)',
  },
  bubbleInner: { paddingHorizontal: spacing.lg, paddingVertical: spacing.md },
  bubbleText: { color: brand.white, fontSize: 15, fontWeight: '600', lineHeight: 21 },
  bubbleMeta: { marginTop: 4, color: brand.splashMuted, fontSize: 11, fontWeight: '500' },
  pinchBtn: {
    marginTop: spacing.lg,
    alignSelf: 'center',
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    borderRadius: radius.full,
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.35)',
  },
  pinchBtnText: { color: brand.splashText, fontSize: 13, fontWeight: '600' },
  feedback: {
    marginTop: spacing.lg,
    textAlign: 'center',
    color: '#fbbf24',
    fontSize: 14,
    fontWeight: '600',
  },
  feedbackOk: { color: '#6ee7b7' },
});
