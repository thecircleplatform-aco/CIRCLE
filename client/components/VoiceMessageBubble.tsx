import { Mic, Pause, Play } from 'lucide-react-native';
import React, { memo, useCallback, useMemo, useRef, useState } from 'react';
import {
  Image,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useShellTheme } from '../contexts/ShellThemeContext';
import { resolveShadow } from '../lib/platformShadow';
import { useAudioPlayer, type AudioSource } from '../hooks/useAudioPlayer';
import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { WaveformVisualizer } from './WaveformVisualizer';

type Props = {
  messageId: string;
  mimeType: string;
  durationMs: number;
  audioUrl?: string;
  mediaUrl?: string;
  audioBase64?: string;
  /** @deprecated Kept for callers; avatar uses photo or mic icon instead of a letter. */
  senderInitial?: string;
  senderAvatarUrl?: string;
  /** Wall-clock send time (bottom-right) + optional DM read-receipt dot when outgoing */
  sentTimeLabel?: string;
  /** 1:1 DMs: red / blue / green read receipt in front of the time */
  receiptDotColor?: string;
  tone?: 'incoming' | 'outgoing';
  /** Stretch waveform to bubble width (e.g. under a reply strip) */
  fillWidth?: boolean;
  /** On-device / server transcript (see Transcribe in message menu). */
  voiceTranscript?: string;
};

function formatClipDur(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return m > 0 ? `${m}:${r.toString().padStart(2, '0')}` : `0:${r.toString().padStart(2, '0')}`;
}

function seededLevels(id: string, n: number): number[] {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const out: number[] = [];
  for (let i = 0; i < n; i++) {
    h ^= h << 13;
    h ^= h >>> 17;
    h ^= h << 5;
    const u = (h >>> 0) / 0xffffffff;
    out.push(0.14 + u * 0.78);
  }
  return out;
}

function VoiceMessageBubbleInner(props: Props) {
  const { theme } = useShellTheme();
  const source = useMemo<AudioSource | null>(() => {
    const raw = props.audioUrl?.trim() || props.mediaUrl?.trim();
    if (raw) {
      if (raw.startsWith('blob:') || raw.startsWith('file:')) {
        return { kind: 'uri', uri: raw, mimeType: props.mimeType };
      }
      return { kind: 'remote', url: raw, mimeType: props.mimeType };
    }
    if (props.audioBase64) {
      return { kind: 'base64', data: props.audioBase64, mimeType: props.mimeType };
    }
    return null;
  }, [props.audioBase64, props.audioUrl, props.mediaUrl, props.mimeType]);

  const levels = useMemo(() => seededLevels(props.messageId, 72), [props.messageId]);

  const player = useAudioPlayer(props.messageId, source, props.durationMs);
  const { playing, busy, durationMs, error, toggle, seekRatio, progress } = player;

  const barW = useRef(0);
  const [waveW, setWaveW] = useState(0);

  const onWaveLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    barW.current = w;
    setWaveW(w);
  }, []);

  const onSeekPress = useCallback(
    (ev: { nativeEvent: { locationX: number } }) => {
      const w = barW.current;
      if (w <= 0) return;
      void seekRatio(ev.nativeEvent.locationX / w);
    },
    [seekRatio]
  );

  if (!source) {
    return <Text style={styles.errText}>Missing audio</Text>;
  }

  const tone = props.tone ?? 'incoming';
  const outgoing = tone === 'outgoing';
  const fillWidth = props.fillWidth ?? false;
  const voiceA11yLabelInitial = (props.senderInitial ?? '?').trim().charAt(0).toUpperCase() || '?';
  const waveHeight = fillWidth ? 34 : 30;

  const barCount = useMemo(() => {
    if (waveW <= 0) return fillWidth ? 44 : 32;
    const n = Math.floor(waveW / 3.15);
    return Math.min(58, Math.max(26, n));
  }, [waveW, fillWidth]);

  const dotSize = 8;
  const dotLeft =
    waveW > 0
      ? Math.min(
          Math.max(0, waveW - dotSize),
          Math.max(0, progress * waveW - dotSize / 2)
        )
      : 0;

  const playIconColor = outgoing ? CHAT_BUBBLE.metaOutgoing : theme.accent;
  const playIconFill = playIconColor;

  const avatarUri = props.senderAvatarUrl?.trim();
  const showAvatarColumn = !outgoing;

  return (
    <View
      style={[styles.wrap, fillWidth && styles.wrapFill]}
      accessibilityLabel={`Voice message · ${voiceA11yLabelInitial}`}
    >
      <View style={[styles.mainRow, fillWidth && styles.mainRowFill, !showAvatarColumn && styles.mainRowOutgoing]}>
        {showAvatarColumn ? (
          <View style={styles.avatarWrap} accessibilityRole="image" accessibilityLabel="Sender">
            {avatarUri ? (
              <>
                <Image source={{ uri: avatarUri }} style={styles.avatarPhoto} />
                <View
                  style={[
                    styles.micBadge,
                    { backgroundColor: theme.accent, borderColor: 'rgba(255, 255, 255, 0.35)' },
                  ]}
                >
                  <Mic color={theme.accentFg} size={9} strokeWidth={2.4} />
                </View>
              </>
            ) : (
              <View
                style={[
                  styles.avatarCircle,
                  { backgroundColor: theme.accentSoft, borderColor: theme.borderSubtle },
                ]}
              >
                <Mic color={theme.accent} size={19} strokeWidth={2.25} />
              </View>
            )}
          </View>
        ) : null}

        <View style={styles.voiceColumn}>
          <View style={styles.transportRow}>
            <Pressable
              onPress={() => void toggle()}
              disabled={busy || error}
              style={({ pressed }) => [
                styles.playFab,
                outgoing
                  ? styles.playFabOutgoing
                  : [styles.playFabIncoming, { backgroundColor: theme.accentSoft, borderColor: theme.accent }],
                pressed && styles.pressed,
                error && styles.errBtn,
              ]}
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause voice' : 'Play voice'}
            >
              {busy ? (
                <View style={styles.playBusy}>
                  <Play color={playIconColor} size={16} strokeWidth={2.1} fill={playIconFill} />
                </View>
              ) : playing ? (
                <Pause color={playIconColor} size={16} strokeWidth={2.1} fill={playIconFill} />
              ) : (
                <Play color={playIconColor} size={16} strokeWidth={2.1} fill={playIconFill} />
              )}
            </Pressable>

            <Pressable
              onPress={onSeekPress}
              onLayout={onWaveLayout}
              style={[styles.waveHit, { minHeight: waveHeight }]}
              accessibilityRole="adjustable"
              accessibilityLabel="Seek in voice message"
            >
              <WaveformVisualizer
                levels={levels}
                barCount={barCount}
                progress={progress}
                height={waveHeight}
                variant={tone}
                presentation="sticks"
              />
              {waveW > 0 ? (
                <View
                  style={[
                    { pointerEvents: 'none' },
                    styles.scrubDot,
                    {
                      width: dotSize,
                      height: dotSize,
                      borderRadius: dotSize / 2,
                      top: Math.max(0, (waveHeight - dotSize) / 2),
                      left: dotLeft,
                      backgroundColor: outgoing ? '#FFFFFF' : theme.accent,
                      borderColor: outgoing ? 'rgba(29, 161, 242, 0.45)' : theme.elevated,
                    },
                  ]}
                />
              ) : null}
            </Pressable>

            <View style={styles.trailingMeta}>
              {outgoing && props.receiptDotColor ? (
                <View
                  style={[
                    styles.receiptDot,
                    { backgroundColor: props.receiptDotColor },
                  ]}
                />
              ) : null}
              <Text
                style={[styles.trailingMetaText, outgoing && styles.trailingMetaTextOutgoing]}
                numberOfLines={1}
              >
                <Text style={[styles.durChip, { color: outgoing ? CHAT_BUBBLE.metaOutgoing : theme.textMuted }]}>
                  {formatClipDur(durationMs)}
                </Text>
                {props.sentTimeLabel ? (
                  <Text
                    style={[
                      styles.sentTime,
                      { color: outgoing ? 'rgba(3, 105, 161, 0.88)' : theme.textMuted },
                    ]}
                  >
                    {' · '}
                    {props.sentTimeLabel}
                  </Text>
                ) : null}
              </Text>
              {outgoing && !props.receiptDotColor ? (
                <Text style={styles.readTicks} accessibilityLabel="Read">
                  {'\u00A0'}
                  {'✓✓'}
                </Text>
              ) : null}
            </View>
          </View>
        </View>
      </View>

      {error ? <Text style={styles.errText}>Could not play on this device</Text> : null}

      {props.voiceTranscript?.trim() ? (
        <Text
          style={[
            styles.transcript,
            outgoing && styles.transcriptOutgoing,
            outgoing ? styles.transcriptAlignOutgoing : styles.transcriptAlignIncoming,
          ]}
          selectable
          accessibilityLabel="Voice transcript"
        >
          {props.voiceTranscript.trim()}
        </Text>
      ) : null}
    </View>
  );
}

export const VoiceMessageBubble = memo(VoiceMessageBubbleInner);

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'stretch',
    width: '100%',
    maxWidth: '100%',
    minWidth: 0,
  },
  wrapFill: {
    alignSelf: 'stretch',
    width: '100%',
    marginTop: 1,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 48,
    width: '100%',
    minWidth: 0,
  },
  mainRowOutgoing: {
    gap: 8,
  },
  mainRowFill: {
    width: '100%',
  },
  voiceColumn: {
    flex: 1,
    minWidth: 0,
  },
  transportRow: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    minWidth: 0,
    gap: 8,
  },
  playFab: {
    width: 38,
    height: 38,
    borderRadius: 19,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  playFabIncoming: {
    borderWidth: StyleSheet.hairlineWidth,
  },
  playFabOutgoing: {
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 20, 26, 0.1)',
  },
  waveHit: {
    flex: 1,
    minWidth: 64,
    position: 'relative',
    justifyContent: 'center',
  },
  trailingMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 0,
    gap: 2,
  },
  trailingMetaText: {
    flexShrink: 1,
    minWidth: 0,
    textAlign: 'left',
  },
  trailingMetaTextOutgoing: {
    textAlign: 'right',
  },
  durChip: {
    fontSize: 12,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.15,
  },
  avatarWrap: {
    width: 40,
    height: 40,
    position: 'relative',
    flexShrink: 0,
  },
  avatarCircle: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarPhoto: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(148, 163, 184, 0.22)',
  },
  micBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 18,
    height: 18,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      web: { boxShadow: 'none', elevation: 0 },
      default: {
        ...resolveShadow({
          shadowColor: '#0f172a',
          shadowOpacity: 0.18,
          shadowRadius: 1,
          shadowOffset: { width: 0, height: 1 },
        }),
        elevation: 2,
      },
    }),
  },
  playBusy: {
    opacity: 0.35,
  },
  scrubDot: {
    position: 'absolute',
    zIndex: 3,
    borderWidth: 1.75,
    ...Platform.select({
      web: { boxShadow: 'none', elevation: 0 },
      default: {
        ...resolveShadow({
          shadowColor: '#0f172a',
          shadowOpacity: 0.13,
          shadowRadius: 2,
          shadowOffset: { width: 0, height: 1 },
        }),
        elevation: 2,
      },
    }),
  },
  sentTime: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.06,
    fontVariant: ['tabular-nums'],
  },
  readTicks: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: -3,
    color: CHAT_BUBBLE.readTickBlue,
  },
  receiptDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 3,
  },
  pressed: {
    opacity: 0.75,
  },
  errBtn: {
    opacity: 0.5,
  },
  errText: {
    fontSize: 12,
    color: '#b91c1c',
    marginTop: 4,
  },
  transcript: {
    marginTop: 8,
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
    color: '#334155',
    maxWidth: '100%',
  },
  transcriptOutgoing: {
    color: 'rgba(255, 255, 255, 0.92)',
  },
  transcriptAlignIncoming: {
    textAlign: 'left',
  },
  transcriptAlignOutgoing: {
    textAlign: 'right',
  },
});
