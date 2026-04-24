import { Pause, Play, Send, Square, Trash2, Lock } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import type { VoiceRecorderControls } from '../hooks/useVoiceRecorder';
import { VOICE_MAX_DURATION_MS } from '../lib/voiceRecorderConfig';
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

  return (
    <GestureDetector gesture={pan}>
      <View
        style={[
          styles.shell,
          nearLimit && styles.shellWarn,
          slideCancel && styles.shellCancel,
        ]}
      >
        {locked ? (
          <View style={styles.lockRow}>
            <Lock color="#5E5CE6" size={14} strokeWidth={2.2} />
            <Text style={styles.lockText}>Hands-free — finish with Stop or Send</Text>
          </View>
        ) : null}
        {slideCancel && (phase === 'recording' || phase === 'paused') ? (
          <Text style={styles.cancelHint}>Release to cancel</Text>
        ) : null}
        <View style={styles.row}>
          <Pressable
            accessibilityLabel="Delete recording"
            onPress={() => void discardSession()}
            style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
          >
            <Trash2 color="#b91c1c" size={22} strokeWidth={2} />
          </Pressable>

          <View style={styles.center}>
            <Text
              style={[styles.timer, nearLimit && styles.timerWarn]}
              numberOfLines={1}
            >
              {formatTimer(durationMs)}
              {nearLimit ? ` · ${Math.ceil(remainingMs / 1000)}s` : ''}
            </Text>
            <WaveformVisualizer levels={waveformLevels} barCount={26} />
          </View>

          {showReview ? (
            <View style={styles.actions}>
              {canPause && phase === 'recording' ? (
                <Pressable
                  accessibilityLabel="Pause recording"
                  onPress={() => void pauseEngine()}
                  style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                >
                  <Pause color="#0f172a" size={22} strokeWidth={2} />
                </Pressable>
              ) : null}
              {canPause && phase === 'paused' ? (
                <Pressable
                  accessibilityLabel="Resume recording"
                  onPress={() => void resumeEngine()}
                  style={({ pressed }) => [styles.iconBtn, pressed && styles.pressed]}
                >
                  <Play color="#0f172a" size={22} strokeWidth={2} />
                </Pressable>
              ) : null}
              <Pressable
                accessibilityLabel="Stop and review"
                onPress={() => void stopToPreview()}
                style={({ pressed }) => [styles.iconBtn, styles.stopBtn, pressed && styles.pressed]}
              >
                <Square color="#ffffff" size={18} fill="#ffffff" strokeWidth={0} />
              </Pressable>
            </View>
          ) : null}

          {showPreview ? (
            <Pressable
              accessibilityLabel="Send voice message"
              onPress={() => void sendFromPreview()}
              style={({ pressed }) => [styles.sendBtn, pressed && styles.pressed]}
            >
              <Send color="#ffffff" size={20} strokeWidth={2.2} />
            </Pressable>
          ) : null}
        </View>
        {Platform.OS === 'web' ? (
          <Text style={styles.webHint}>Swipe left on the bar to cancel · swipe up to lock hands-free</Text>
        ) : (
          <Text style={styles.webHint}>Slide left to cancel · slide up to lock</Text>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  shell: {
    marginHorizontal: 10,
    marginTop: 4,
    marginBottom: 6,
    paddingVertical: 10,
    paddingHorizontal: 10,
    borderRadius: 10,
    backgroundColor: '#ffffff',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(15, 23, 42, 0.08)',
    ...(Platform.OS === 'web'
      ? { boxShadow: '0px 2px 12px rgba(15, 23, 42, 0.08)' }
      : {
          shadowColor: '#000',
          shadowOpacity: 0.08,
          shadowRadius: 8,
          shadowOffset: { width: 0, height: 2 },
          elevation: 3,
        }),
  },
  shellWarn: {
    borderColor: 'rgba(220, 38, 38, 0.45)',
    backgroundColor: '#fffbeb',
  },
  shellCancel: {
    borderColor: 'rgba(220, 38, 38, 0.65)',
    backgroundColor: '#fef2f2',
  },
  lockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  lockText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#1e40af',
  },
  cancelHint: {
    fontSize: 12,
    fontWeight: '700',
    color: '#b91c1c',
    marginBottom: 6,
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
    gap: 4,
  },
  timer: {
    fontSize: 14,
    fontWeight: '800',
    color: '#0f172a',
    fontVariant: ['tabular-nums'],
  },
  timerWarn: {
    color: '#b45309',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  iconBtn: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
  },
  stopBtn: {
    backgroundColor: '#0f172a',
  },
  sendBtn: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#5E5CE6',
  },
  pressed: {
    opacity: 0.82,
  },
  webHint: {
    marginTop: 8,
    fontSize: 11,
    color: '#94a3b8',
    textAlign: 'center',
  },
});
