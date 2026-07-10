import type { AVPlaybackStatus } from 'expo-av';
import { Film, Play } from 'lucide-react-native';
import React, { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { replyHapticLight } from '../lib/haptics';
import {
  registerExpoVideo,
  unregisterExpoVideo,
} from '../lib/safeExpoAudio';
import { Video, ResizeMode } from '../lib/expoAv';
import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';
import { MessageReceiptTicksWrap } from '@/src/chat-kit/bubbles/MessageReceiptTicks';
import type { OutgoingReceiptStatus } from '@/src/chats/utils/chatMessageMerge';

const DEFAULT_MAX_W = 260;
const DEFAULT_MAX_H = 280;
/** Match `styles.bubble` in ChatScreen so flush video aligns with the bubble shell. */
const R = 7;

function fitMediaBox(
  intrinsicW: number | undefined,
  intrinsicH: number | undefined,
  maxW: number,
  maxH: number
): { w: number; h: number } {
  if (intrinsicW && intrinsicH && intrinsicW > 0 && intrinsicH > 0) {
    const scale = Math.min(maxW / intrinsicW, maxH / intrinsicH);
    return {
      w: Math.max(1, intrinsicW * scale),
      h: Math.max(1, intrinsicH * scale),
    };
  }
  return { w: maxW, h: Math.min(maxH, maxW * (9 / 16)) };
}

function formatClock(ms: number | undefined): string | null {
  if (ms == null || !Number.isFinite(ms) || ms <= 0) return null;
  const totalS = Math.floor(ms / 1000);
  const m = Math.floor(totalS / 60);
  const s = totalS % 60;
  return m > 0 ? `${m}:${s.toString().padStart(2, '0')}` : `0:${s.toString().padStart(2, '0')}`;
}

type Props = {
  uri: string;
  width?: number;
  height?: number;
  maxWidth?: number;
  maxHeight?: number;
  sendingOverlay?: boolean;
  timeOverlay?: string;
  timeOverlayVariant?: 'incoming' | 'outgoing';
  receiptStatus?: OutgoingReceiptStatus;
  darkMode?: boolean;
};

function VideoMessageBubbleInner({
  uri,
  width,
  height,
  maxWidth = DEFAULT_MAX_W,
  maxHeight = DEFAULT_MAX_H,
  sendingOverlay = false,
  timeOverlay,
  timeOverlayVariant = 'incoming',
  receiptStatus,
  darkMode = false,
}: Props) {
  const safeUri = useMemo(() => sanitizePublicMediaUrl(uri) || uri, [uri]);
  const [error, setError] = useState(false);
  const videoRef = useRef<InstanceType<typeof Video> | null>(null);
  const [playerActive, setPlayerActive] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [durationMs, setDurationMs] = useState<number | undefined>(undefined);

  const { w: boxW, h: boxH } = useMemo(
    () => fitMediaBox(width, height, maxWidth, maxHeight),
    [width, height, maxWidth, maxHeight]
  );

  useEffect(() => {
    setPlayerActive(false);
    setLoaded(false);
    setPlaying(false);
    setError(false);
  }, [safeUri]);

  useEffect(() => {
    if (!playerActive || Platform.OS === 'web') return;
    const video = videoRef.current;
    if (!video) return;
    registerExpoVideo(video);
    return () => {
      unregisterExpoVideo(video);
    };
  }, [playerActive, safeUri]);

  useEffect(() => {
    if (!playerActive) return;
    void videoRef.current?.playAsync().catch(() => {
      /* play can race unload */
    });
  }, [playerActive, safeUri]);

  const outgoing = timeOverlayVariant === 'outgoing';

  const onPlaybackStatusUpdate = useCallback((s: AVPlaybackStatus) => {
    if (!s.isLoaded) {
      setLoaded(false);
      setPlaying(false);
      return;
    }
    setLoaded(true);
    setPlaying(Boolean(s.isPlaying));
    if (typeof s.durationMillis === 'number' && s.durationMillis > 0) {
      setDurationMs(s.durationMillis);
    }
  }, []);

  const onPlayPress = useCallback(() => {
    replyHapticLight();
    if (!playerActive) {
      setPlayerActive(true);
      return;
    }
    void videoRef.current?.playAsync().catch(() => {
      /* play can race unload */
    });
  }, [playerActive]);

  const showPoster = !playerActive && !sendingOverlay && !error;
  const showPlayGate = playerActive && loaded && !playing && !sendingOverlay && !error;
  const showLoading = playerActive && !loaded && !error && !sendingOverlay;
  const durationLabel = formatClock(durationMs);

  if (!safeUri || error) {
    return (
      <View
        style={[
          styles.fallback,
          styles.fallbackChrome,
          outgoing ? styles.fallbackOutgoing : styles.fallbackIncoming,
          { width: boxW, height: Math.max(120, boxH) },
        ]}
      >
        <View style={styles.fallbackGlyph}>
          <Film color="#64748b" size={36} strokeWidth={2} />
        </View>
        <Text style={styles.fallbackText}>Video unavailable</Text>
      </View>
    );
  }

  return (
    <View style={[styles.outer, { width: boxW, height: boxH }]}>
      <View style={styles.innerClip}>
        {playerActive ? (
          <Video
            ref={videoRef}
            source={{ uri: safeUri }}
            style={styles.video}
            useNativeControls
            resizeMode={ResizeMode.CONTAIN}
            isLooping={false}
            shouldPlay={false}
            onPlaybackStatusUpdate={onPlaybackStatusUpdate}
            onError={() => setError(true)}
            accessibilityLabel="Chat video"
          />
        ) : (
          <View style={styles.poster} accessibilityLabel="Chat video">
            <Film color="#94a3b8" size={36} strokeWidth={2} />
          </View>
        )}

        {showPoster ? (
          <>
            <View style={styles.pauseScrim} pointerEvents="none" />
            <Pressable
              style={styles.playHit}
              onPress={onPlayPress}
              accessibilityRole="button"
              accessibilityLabel="Play video"
            >
              <View style={styles.playFabOuter}>
                <View style={styles.playFab}>
                  <Play color="#f8fafc" size={30} strokeWidth={2.25} style={{ marginLeft: 4 }} />
                </View>
              </View>
            </Pressable>
          </>
        ) : null}

        {showLoading ? (
          <View style={styles.loadingLayer} pointerEvents="none">
            <ActivityIndicator color="#64748b" size="large" />
          </View>
        ) : null}

        {showPlayGate ? (
          <>
            <View style={styles.pauseScrim} pointerEvents="none" />
            <Pressable
              style={styles.playHit}
              onPress={onPlayPress}
              accessibilityRole="button"
              accessibilityLabel="Play video"
            >
              <View style={styles.playFabOuter}>
                <View style={styles.playFab}>
                  <Play color="#f8fafc" size={30} strokeWidth={2.25} style={{ marginLeft: 4 }} />
                </View>
              </View>
            </Pressable>
          </>
        ) : null}

        {durationLabel && showPlayGate ? (
          <View style={[styles.durationPill, styles.cornerNoHit]} pointerEvents="none">
            <Text style={styles.durationText}>{durationLabel}</Text>
          </View>
        ) : null}
      </View>

      {sendingOverlay ? <View style={styles.sendingScrim} /> : null}

      {timeOverlay && !sendingOverlay ? (
        <View
          style={[
            styles.timeChip,
            outgoing ? styles.timeChipCornerOutgoing : styles.timeChipCornerIncoming,
            styles.cornerNoHit,
          ]}
          pointerEvents="none"
        >
          <Text
            style={[
              styles.timeChipText,
              timeOverlayVariant === 'outgoing' && styles.timeChipTextOutgoing,
            ]}
          >
            {timeOverlay}
          </Text>
          {receiptStatus ? (
            <MessageReceiptTicksWrap status={receiptStatus} darkMode={darkMode} size={12} />
          ) : null}
        </View>
      ) : null}
    </View>
  );
}

export const VideoMessageBubble = memo(VideoMessageBubbleInner);

const styles = StyleSheet.create({
  outer: {
    position: 'relative',
    borderRadius: R,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  innerClip: {
    flex: 1,
    borderRadius: R,
    overflow: 'hidden',
    backgroundColor: 'transparent',
  },
  poster: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#0f172a',
  },
  video: {
    width: '100%',
    height: '100%',
    ...Platform.select({
      web: {
        backgroundColor: '#000',
      } as object,
      default: {},
    }),
  },
  loadingLayer: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(248, 250, 252, 0.65)',
    zIndex: 2,
  },
  pauseScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.18)',
    zIndex: 3,
  },
  playHit: {
    ...StyleSheet.absoluteFillObject,
    zIndex: 4,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playFabOuter: {
    width: 72,
    height: 72,
    borderRadius: 36,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
  },
  playFab: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: StyleSheet.hairlineWidth * 2,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  /** Total length — top-left so it never stacks on native controls at the bottom (web). */
  durationPill: {
    position: 'absolute',
    left: 8,
    top: 8,
    zIndex: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(11, 20, 26, 0.48)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(248, 250, 252, 0.12)',
  },
  cornerNoHit: {
    pointerEvents: 'none',
  },
  durationText: {
    fontSize: 11,
    fontWeight: '700',
    color: '#f1f5f9',
    letterSpacing: 0.3,
    fontVariant: ['tabular-nums'],
  },
  sendingScrim: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 8,
  },
  fallback: {
    borderRadius: R,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    paddingVertical: 16,
  },
  fallbackChrome: {
    borderWidth: StyleSheet.hairlineWidth * 2,
  },
  fallbackIncoming: {
    borderColor: CHAT_BUBBLE.incomingBorder,
    backgroundColor: '#f1f5f9',
  },
  fallbackOutgoing: {
    borderColor: CHAT_BUBBLE.outgoingBorder,
    backgroundColor: '#e0f4fc',
  },
  fallbackGlyph: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: 'rgba(148, 163, 184, 0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallbackText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748b',
  },
  /** Sent time — bottom corner: incoming left, outgoing right (matches image bubbles). */
  timeChip: {
    position: 'absolute',
    bottom: 8,
    zIndex: 7,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 8,
    backgroundColor: 'rgba(11, 20, 26, 0.48)',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(248, 250, 252, 0.1)',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  timeChipCornerIncoming: {
    left: 8,
  },
  timeChipCornerOutgoing: {
    right: 8,
  },
  receiptDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  timeChipText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#f8fafc',
    letterSpacing: 0.2,
    fontVariant: ['tabular-nums'],
  },
  timeChipTextOutgoing: {
    color: '#ffffff',
  },
});
