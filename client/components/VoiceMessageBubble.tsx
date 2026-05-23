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
import { voiceBubbleChromeFromTheme, VOICE_BUBBLE_LAYOUT } from '../lib/voiceBubbleChrome';
import type { VoiceTranscriptMeta } from '../lib/voiceTranscriptionTypes';
import { useVoiceTranscription } from '../hooks/useVoiceTranscription';
import { WaveformVisualizer } from './WaveformVisualizer';
import { VoiceTranscriptPanel } from './voice/VoiceTranscriptPanel';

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
  voiceTranscriptMeta?: VoiceTranscriptMeta;
  /** When set, enables AI transcript panel + server pipeline. */
  transcriptionUserId?: string | null;
  transcriptionChatId?: string | null;
  preferredLang?: string;
};

/** Telegram-style clip length: `00:04`, `1:05`, etc. */
function formatClipDur(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m.toString().padStart(2, '0')}:${r.toString().padStart(2, '0')}`;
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
  const waveHeight = fillWidth ? 34 : VOICE_BUBBLE_LAYOUT.waveHeight;
  const chrome = useMemo(() => voiceBubbleChromeFromTheme(theme, tone), [theme, tone]);

  const barCount = useMemo(() => {
    if (waveW <= 0) return fillWidth ? 40 : 34;
    const n = Math.floor(waveW / 2.85);
    return Math.min(52, Math.max(28, n));
  }, [waveW, fillWidth]);

  const localPlayUri =
    source?.kind === 'uri' && source.uri.startsWith('file:') ? source.uri : undefined;

  const tx = useVoiceTranscription({
    userId: props.transcriptionUserId ?? null,
    chatId: props.transcriptionChatId ?? null,
    messageId: props.messageId,
    voiceTranscript: props.voiceTranscript,
    voiceTranscriptMeta: props.voiceTranscriptMeta,
    preferredLang: props.preferredLang ?? 'en',
    voiceMedia: {
      mimeType: props.mimeType,
      mediaUrl: props.audioUrl?.trim() || props.mediaUrl?.trim(),
      audioBase64: props.audioBase64,
      localPlayUri,
    },
    pollWhileProcessing: Boolean(props.transcriptionUserId && props.transcriptionChatId),
  });

  const hasTranslation = Boolean(
    props.preferredLang &&
      tx.meta?.translations?.[props.preferredLang]?.trim()
  );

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
          <View style={styles.voiceRow}>
            <Pressable
              onPress={() => void toggle()}
              disabled={busy || error}
              style={({ pressed }) => [
                styles.playDisc,
                { backgroundColor: chrome.playDisc },
                pressed && styles.playDiscPressed,
                error && styles.errBtn,
              ]}
              accessibilityRole="button"
              accessibilityLabel={playing ? 'Pause voice' : 'Play voice'}
            >
              {busy ? (
                <View style={styles.playBusy}>
                  <Play color={chrome.playIcon} size={22} strokeWidth={0} fill={chrome.playIcon} />
                </View>
              ) : playing ? (
                <Pause color={chrome.playIcon} size={22} strokeWidth={2.2} fill={chrome.playIcon} />
              ) : (
                <Play color={chrome.playIcon} size={22} strokeWidth={0} fill={chrome.playIcon} />
              )}
            </Pressable>

            <View style={styles.waveColumn}>
              <Pressable
                onPress={onSeekPress}
                onLayout={onWaveLayout}
                style={[styles.waveHit, { height: waveHeight }]}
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
                  stickPlayedColor={chrome.wavePlayed}
                  stickIdleColor={chrome.waveIdle}
                />
              </Pressable>

              <View style={styles.metaRow}>
                <View style={styles.metaLeft}>
                  <Text style={[styles.durChip, { color: chrome.meta }]}>{formatClipDur(durationMs)}</Text>
                  {outgoing && props.receiptDotColor ? (
                    <View
                      style={[styles.receiptDot, { backgroundColor: props.receiptDotColor }]}
                      accessibilityLabel="Delivery status"
                    />
                  ) : null}
                </View>
                <View style={styles.metaRight}>
                  {props.sentTimeLabel ? (
                    <Text style={[styles.sentTime, { color: chrome.meta }]} numberOfLines={1}>
                      {props.sentTimeLabel}
                    </Text>
                  ) : null}
                  {outgoing ? (
                    <Text
                      style={[styles.readTicks, { color: chrome.readTick }]}
                      accessibilityLabel="Read"
                    >
                      {' ✓✓'}
                    </Text>
                  ) : null}
                </View>
              </View>
            </View>
          </View>
        </View>
      </View>

      {error ? <Text style={styles.errText}>Could not play on this device</Text> : null}

      {props.transcriptionUserId && props.transcriptionChatId ? (
        <VoiceTranscriptPanel
          outgoing={outgoing}
          expanded={tx.expanded}
          onToggleExpanded={tx.toggleExpanded}
          displayText={tx.displayText}
          mode={tx.mode}
          onModeChange={tx.setMode}
          processing={tx.processing}
          statusLine={tx.statusLine}
          busy={tx.busy}
          error={tx.error}
          showAiBadge={tx.showAiBadge}
          detectedLanguage={tx.detectedLanguage}
          onTranslate={() => void tx.requestTranslate()}
          onRetry={() => void tx.requestTranscription()}
          summary={tx.summary}
          keyPoints={tx.keyPoints}
          hasTranslation={hasTranslation}
        />
      ) : props.voiceTranscript?.trim() ? (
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
    minWidth: VOICE_BUBBLE_LAYOUT.minBubbleWidth,
  },
  wrapFill: {
    alignSelf: 'stretch',
    width: '100%',
    marginTop: 1,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    minHeight: VOICE_BUBBLE_LAYOUT.playSize,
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
  voiceRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    width: '100%',
    minWidth: 0,
    gap: 10,
  },
  playDisc: {
    width: VOICE_BUBBLE_LAYOUT.playSize,
    height: VOICE_BUBBLE_LAYOUT.playSize,
    borderRadius: VOICE_BUBBLE_LAYOUT.playSize / 2,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    marginTop: 1,
  },
  waveColumn: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: 4,
    paddingTop: 2,
  },
  waveHit: {
    width: '100%',
    justifyContent: 'center',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '100%',
    minHeight: 16,
    gap: 8,
  },
  metaLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    flexShrink: 0,
  },
  metaRight: {
    flexDirection: 'row',
    alignItems: 'center',
    flexShrink: 1,
    minWidth: 0,
    justifyContent: 'flex-end',
  },
  durChip: {
    fontSize: 10,
    fontWeight: '600',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0,
    opacity: 0.78,
  },
  avatarWrap: {
    width: 36,
    height: 36,
    position: 'relative',
    flexShrink: 0,
  },
  avatarCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  avatarPhoto: {
    width: 36,
    height: 36,
    borderRadius: 18,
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
  sentTime: {
    fontSize: 10,
    fontWeight: '500',
    letterSpacing: 0,
    fontVariant: ['tabular-nums'],
    opacity: 0.72,
  },
  readTicks: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: -2,
    marginTop: -1,
    opacity: 0.85,
  },
  receiptDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  playDiscPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.96 }],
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
