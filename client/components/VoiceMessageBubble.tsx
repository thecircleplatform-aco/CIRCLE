import { Mic, Pause, Play } from 'lucide-react-native';
import React, { useCallback, useMemo, useRef, useState } from 'react';
import { LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';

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
  /** First letter / glyph for avatar placeholder */
  senderInitial?: string;
  /** Wall-clock send time (bottom-right) + optional DM read-receipt dot when outgoing */
  sentTimeLabel?: string;
  /** 1:1 DMs: red / blue / green read receipt in front of the time */
  receiptDotColor?: string;
  tone?: 'incoming' | 'outgoing';
  /** Stretch waveform to bubble width (e.g. under a reply strip) */
  fillWidth?: boolean;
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
    out.push(0.12 + u * 0.82);
  }
  return out;
}

export function VoiceMessageBubble(props: Props) {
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

  const levels = useMemo(() => seededLevels(props.messageId, 36), [props.messageId]);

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
  const initial = (props.senderInitial ?? '?').trim().charAt(0).toUpperCase() || '?';
  const barCount = fillWidth ? 38 : 22;
  const waveHeight = fillWidth ? 28 : 26;

  const dotSize = 10;
  const dotLeft =
    waveW > 0
      ? Math.min(
          Math.max(0, waveW - dotSize),
          Math.max(0, progress * waveW - dotSize / 2)
        )
      : 0;

  return (
    <View style={[styles.wrap, fillWidth && styles.wrapFill]}>
      <View style={[styles.mainRow, fillWidth && styles.mainRowFill]}>
        <View style={styles.avatarWrap}>
          <View style={[styles.avatarCircle, outgoing && styles.avatarCircleOutgoing]}>
            <Text style={[styles.avatarLetter, outgoing && styles.avatarLetterOutgoing]}>
              {initial}
            </Text>
          </View>
          <View style={styles.micBadge}>
            <Mic color="#ffffff" size={10} strokeWidth={2.5} />
          </View>
        </View>

        <Pressable
          onPress={() => void toggle()}
          disabled={busy || error}
          style={({ pressed }) => [
            styles.playHit,
            pressed && styles.pressed,
            error && styles.errBtn,
          ]}
          accessibilityRole="button"
          accessibilityLabel={playing ? 'Pause voice' : 'Play voice'}
        >
          {busy ? (
            <View style={styles.playBusy}>
              <Play
                color={outgoing ? '#FFFFFF' : '#5E5CE6'}
                size={18}
                strokeWidth={2}
                fill={outgoing ? '#FFFFFF' : '#5E5CE6'}
              />
            </View>
          ) : playing ? (
            <Pause
              color={outgoing ? '#FFFFFF' : '#5E5CE6'}
              size={18}
              strokeWidth={2}
              fill={outgoing ? '#FFFFFF' : '#5E5CE6'}
            />
          ) : (
            <Play
              color={outgoing ? '#FFFFFF' : '#5E5CE6'}
              size={18}
              strokeWidth={2}
              fill={outgoing ? '#FFFFFF' : '#5E5CE6'}
            />
          )}
        </Pressable>

        <View style={[styles.waveCol, fillWidth ? styles.waveColFill : styles.waveColFixed]}>
          <Pressable
            onPress={onSeekPress}
            onLayout={onWaveLayout}
            style={[styles.waveBox, { minHeight: waveHeight }]}
            accessibilityRole="adjustable"
            accessibilityLabel="Seek in voice message"
          >
            <WaveformVisualizer
              levels={levels}
              barCount={barCount}
              progress={progress}
              height={waveHeight}
              variant={tone}
            />
            {waveW > 0 ? (
              <View
                pointerEvents="none"
                style={[
                  styles.scrubDot,
                  {
                    width: dotSize,
                    height: dotSize,
                    borderRadius: dotSize / 2,
                    left: dotLeft,
                  },
                ]}
              />
            ) : null}
          </Pressable>
        </View>
      </View>

      {props.sentTimeLabel ? (
        <View style={styles.footerLine}>
          <Text
            style={[styles.clipDurFooter, outgoing && styles.clipDurFooterOutgoing]}
            numberOfLines={1}
          >
            {formatClipDur(durationMs)}
          </Text>
          <View style={styles.footerSpacer} />
          {outgoing && props.receiptDotColor ? (
            <View
              style={[
                styles.receiptDot,
                { backgroundColor: props.receiptDotColor },
              ]}
            />
          ) : null}
          <Text
            style={[styles.sentTime, outgoing ? styles.sentTimeOutgoing : styles.sentTimeIncoming]}
          >
            {props.sentTimeLabel}
          </Text>
          {outgoing && !props.receiptDotColor ? (
            <Text style={styles.readTicks} accessibilityLabel="Read">
              {'\u00A0'}
              {'✓✓'}
            </Text>
          ) : null}
        </View>
      ) : (
        <Text style={[styles.clipDurSolo, outgoing && styles.clipDurFooterOutgoing]} numberOfLines={1}>
          {formatClipDur(durationMs)}
        </Text>
      )}

      {error ? <Text style={styles.errText}>Could not play on this device</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    alignSelf: 'flex-start',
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
    gap: 6,
    minHeight: 0,
  },
  mainRowFill: {
    width: '100%',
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
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'visible',
  },
  avatarCircleOutgoing: {
    backgroundColor: 'rgba(255, 255, 255, 0.88)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(11, 20, 26, 0.08)',
  },
  avatarLetter: {
    fontSize: 15,
    fontWeight: '800',
    color: '#64748b',
    letterSpacing: -0.5,
  },
  avatarLetterOutgoing: {
    color: '#475569',
  },
  micBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 20,
    height: 20,
    borderRadius: 7,
    backgroundColor: '#5E5CE6',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.35)',
    shadowColor: '#0f172a',
    shadowOpacity: 0.2,
    shadowRadius: 2,
    shadowOffset: { width: 0, height: 1 },
    elevation: 2,
  },
  playHit: {
    width: 28,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  playBusy: {
    opacity: 0.35,
  },
  waveCol: {
    paddingTop: 0,
  },
  waveColFill: {
    flex: 1,
    minWidth: 0,
  },
  waveColFixed: {
    width: 104,
    flexShrink: 0,
  },
  waveBox: {
    position: 'relative',
    justifyContent: 'flex-end',
  },
  scrubDot: {
    position: 'absolute',
    bottom: 2,
    zIndex: 3,
    backgroundColor: CHAT_BUBBLE.readTickBlue,
    borderWidth: 2,
    borderColor: '#ffffff',
  },
  /** Clip length left, clock + ticks right (WhatsApp-style single footer row) */
  footerLine: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    minHeight: 17,
  },
  footerSpacer: {
    flex: 1,
  },
  clipDurFooter: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.05,
  },
  clipDurFooterOutgoing: {
    color: CHAT_BUBBLE.metaOutgoing,
  },
  clipDurSolo: {
    marginTop: 3,
    fontSize: 11,
    fontWeight: '600',
    color: '#64748b',
    fontVariant: ['tabular-nums'],
  },
  sentTime: {
    fontSize: 11,
    fontWeight: '500',
    letterSpacing: 0.08,
    fontVariant: ['tabular-nums'],
  },
  sentTimeIncoming: {
    color: CHAT_BUBBLE.metaIncoming,
  },
  sentTimeOutgoing: {
    color: CHAT_BUBBLE.metaOutgoing,
  },
  readTicks: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -3,
    color: CHAT_BUBBLE.readTickBlue,
  },
  receiptDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    marginRight: 1,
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
});
