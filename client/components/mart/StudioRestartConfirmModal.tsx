import React, { useEffect } from 'react';
import { Modal, Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { AnimatedNotoEmoji } from '../chat/AnimatedNotoEmoji';
import { PremiumPressable } from '../premium/PremiumPressable';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { motionEaseOut, motionMs, motionSpringCard } from '../../lib/appMotion';

type Props = {
  visible: boolean;
  onStay: () => void;
  onRestart: () => void;
};

export function StudioRestartConfirmModal({ visible, onStay, onRestart }: Props) {
  const { mode } = useShellTheme();
  const dark = mode === 'dark';
  const cardScale = useSharedValue(0.92);
  const cardOpacity = useSharedValue(0);

  useEffect(() => {
    if (!visible) return;
    cardScale.value = 0.92;
    cardOpacity.value = 0;
    cardOpacity.value = withTiming(1, { duration: motionMs.enter, easing: motionEaseOut });
    cardScale.value = withSpring(1, motionSpringCard);
  }, [visible, cardOpacity, cardScale]);

  const cardAnim = useAnimatedStyle(() => ({
    opacity: cardOpacity.value,
    transform: [{ scale: cardScale.value }],
  }));

  const surface = dark ? '#1c1c1e' : '#ffffff';
  const border = dark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)';
  const titleColor = dark ? '#f8fafc' : '#0f172a';
  const bodyColor = dark ? '#94a3b8' : '#64748b';

  return (
    <Modal visible={visible} transparent animationType="none" onRequestClose={onStay}>
      <View style={styles.root}>
        <Animated.View entering={FadeIn.duration(220)} exiting={FadeOut.duration(160)} style={styles.backdrop}>
          <Pressable style={StyleSheet.absoluteFillObject} onPress={onStay} accessibilityLabel="Dismiss" />
        </Animated.View>

        <Animated.View style={[styles.card, cardAnim, { backgroundColor: surface, borderColor: border }]}>
          <View style={styles.emojiWrap}>
            <AnimatedNotoEmoji emoji="🔄" size={52} compact animated />
          </View>
          <Text style={[styles.title, { color: titleColor }]}>Restart Circle Studio?</Text>
          <Text style={[styles.body, { color: bodyColor }]}>
            This process cannot be undone. Your whole Circle Studio chat history will be deleted.
          </Text>
          <View style={styles.actions}>
            <PremiumPressable
              accessibilityRole="button"
              accessibilityLabel="Stay in Circle Studio"
              onPress={onStay}
              style={[styles.btn, styles.btnStay, { borderColor: border, backgroundColor: dark ? '#2c2c2e' : '#f8fafc' }]}
              scaleTo={0.97}
            >
              <Text style={[styles.btnStayText, { color: titleColor }]}>Stay</Text>
            </PremiumPressable>
            <PremiumPressable
              accessibilityRole="button"
              accessibilityLabel="Restart Circle Studio"
              onPress={onRestart}
              style={[styles.btn, styles.btnRestart]}
              scaleTo={0.97}
            >
              <Text style={styles.btnRestartText}>Restart</Text>
            </PremiumPressable>
          </View>
        </Animated.View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 28,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(0,0,0,0.48)',
  },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 22,
    paddingTop: 22,
    paddingBottom: 18,
    alignItems: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 10 },
    elevation: 12,
  },
  emojiWrap: {
    marginBottom: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: 0.1,
    marginBottom: 8,
  },
  body: {
    fontSize: 14.5,
    lineHeight: 21,
    fontWeight: '500',
    textAlign: 'center',
    marginBottom: 18,
  },
  actions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  btn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  btnStay: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  btnStayText: {
    fontSize: 15,
    fontWeight: '700',
  },
  btnRestart: {
    backgroundColor: '#dc2626',
  },
  btnRestartText: {
    fontSize: 15,
    fontWeight: '800',
    color: '#ffffff',
  },
});
