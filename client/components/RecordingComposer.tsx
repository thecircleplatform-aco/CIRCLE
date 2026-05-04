import { Lock, Pause, Play, Send, Square, Trash2 } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { useShellTheme } from '../contexts/ShellThemeContext';
import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import type { VoiceRecorderControls } from '../hooks/useVoiceRecorder';
import { WaveformVisualizer } from './WaveformVisualizer';

function formatTimer(ms: number) {
  const s = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${r.toString().padStart(2, '0')}`;
}

type Props = {
  voice: VoiceRecorderControls;
};

export function RecordingComposer({ voice }: Props) {
  const { theme } = useShellTheme();
  const {
    phase,
    durationMs,
    nearLimit,
    locked,
    slideCancel,
    waveformLevels,
    canPause,
    maxDurationMs,
    setSlideCancel,
    setLocked,
    pauseEngine,
    resumeEngine,
    stopToPreview,
    discardSession,
    sendFromPreview,
  } = voice;

  const remainingMs = Math.max(0, maxDurationMs - durationMs);

  const pan = useMemo(
    () =>
      Gesture.Pan()
        .activeOffsetX([-8, 8])
        .activeOffsetY([-10, 10])
        .onUpdate((e) => {
          if (phase !== 'recording' && phase !== 'paused') return;
          setSlideCancel(e.translationX < -56);
          if (e.translationY < -52) setLocked(true);
        })
        .onEnd((e) => {
          if ((phase === 'recording' || phase === 'paused') && e.translationX < -56) {
            void discardSession();
          }
          setSlideCancel(false);
        }),
    [phase, discardSession, setLocked, setSlideCancel]
  );

  const showReview = phase === 'recording' || phase === 'paused';
  const showPreview = phase === 'preview';

  const warnBorder = theme.mode === 'light' ? 'rgba(220, 38, 38, 0.45)' : 'rgba(248, 113, 113, 0.5)';
  const warnBg = theme.mode === 'light' ? '#fffbeb' : 'rgba(127, 29, 29, 0.22)';
  const cancelBorder = theme.mode === 'light' ? 'rgba(220, 38, 38, 0.65)' : 'rgba(248, 113, 113, 0.55)';
  const cancelBg = theme.mode === 'light' ? '#fef2f2' : 'rgba(127, 29, 29, 0.28)';
  const lockTint = theme.mode === 'light' ? '#1e40af' : theme.accent;

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[
          styles.shell,
          {
            backgroundColor: theme.elevated,
            borderColor: theme.border,
            ...(Platform.OS === 'web'
              ? {
                  boxShadow:
                    theme.mode === 'light'
                      ? '0 2px 14px rgba(34, 158, 217, 0.1)'
                      : '0 4px 20px rgba(0, 0, 0, 0.35)',
                }
              : {
                  shadowColor: '#229ED9',
                  shadowOpacity: theme.mode === 'light' ? 0.12 : 0.2,
                  shadowRadius: 10,
                  shadowOffset: { width: 0, height: 3 },
                  elevation: 4,
                }),
          },
          nearLimit && { borderColor: warnBorder, backgroundColor: warnBg },
          slideCancel && { borderColor: cancelBorder, backgroundColor: cancelBg },
        ]}
      >
        {locked ? (
          <View style={styles.lockRow}>
            <Lock color={theme.accent} size={14} strokeWidth={2.2} />
            <Text style={[styles.lockText, { color: lockTint }]}>Hands-free — tap Stop or Send when finished</Text>
          </View>
        ) : null}
        {slideCancel && (phase === 'recording' || phase === 'paused') ? (
          <Text style={[styles.cancelHint, { color: theme.errorText }]}>Release to cancel</Text>
        ) : null}
        <View style={styles.row}>
          <Pressable
            accessibilityLabel="Delete recording"
            onPress={() => void discardSession()}
            style={({ pressed }) => [
              styles.iconBtn,
              { backgroundColor: theme.surface2 },
              pressed && styles.pressed,
            ]}
          >
            <Trash2 color={theme.mode === 'light' ? '#b91c1c' : theme.errorText} size={20} strokeWidth={2} />
          </Pressable>

          <View style={styles.center}>
            <Text
              style={[
                styles.timer,
                { color: CHAT_BUBBLE.metaOutgoing },
                nearLimit && { color: theme.mode === 'light' ? '#b45309' : '#fbbf24' },
              ]}
              numberOfLines={1}
            >
              {formatTimer(durationMs)}
              {nearLimit ? ` · ${Math.ceil(remainingMs / 1000)}s` : ''}
            </Text>
            <WaveformVisualizer
              levels={waveformLevels}
              barCount={20}
              height={22}
              presentation="dots"
              variant="outgoing"
            />
          </View>

          {showReview ? (
            <View style={styles.actions}>
              {canPause && phase === 'recording' ? (
                <Pressable
                  accessibilityLabel="Pause recording"
                  onPress={() => void pauseEngine()}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    { backgroundColor: theme.surface2 },
                    pressed && styles.pressed,
                  ]}
                >
                  <Pause color={theme.text} size={22} strokeWidth={2} />
                </Pressable>
              ) : null}
              {canPause && phase === 'paused' ? (
                <Pressable
                  accessibilityLabel="Resume recording"
                  onPress={() => void resumeEngine()}
                  style={({ pressed }) => [
                    styles.iconBtn,
                    { backgroundColor: theme.surface2 },
                    pressed && styles.pressed,
                  ]}
                >
                  <Play color={theme.text} size={22} strokeWidth={2} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityLabel="Stop and review"
                onPress={() => void stopToPreview()}
                style={({ pressed }) => [
                  styles.iconBtn,
                  { backgroundColor: theme.accent },
                  pressed && styles.pressed,
                ]}
              >
                <Square color={theme.accentFg} size={16} fill={theme.accentFg} strokeWidth={0} />
              </Pressable>
            </View>
          ) : null}

          {showPreview ? (
            <Pressable
              accessibilityLabel="Send voice message"
              onPress={() => void sendFromPreview()}
              style={({ pressed }) => [
                styles.sendBtn,
                { backgroundColor: theme.accent },
                pressed && styles.pressed,
              ]}
            >
              <Send color={theme.accentFg} size={20} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
        <Text style={[styles.hint, { color: theme.textMuted }]}>
          {Platform.OS === 'web'
            ? 'Drag left on the bar to discard · drag up to lock hands-free'
            : 'Slide left to discard · slide up to lock hands-free'}
        </Text>
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  shell: {
    marginHorizontal: 10,
    marginTop: 4,
    marginBottom: 6,
    paddingVertical: 8,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  lockText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 16,
  },
  cancelHint: {
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 8,
    textAlign: 'center',
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  center: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  timer: {
    fontSize: 13,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pressed: {
    opacity: 0.82,
  },
  hint: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 14,
    letterSpacing: 0.15,
  },
});
