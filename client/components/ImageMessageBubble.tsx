import { Image as ExpoImage } from 'expo-image';
import { ImageOff } from 'lucide-react-native';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Image as RNImage, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { replyHapticLight } from '../lib/haptics';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';

const DOUBLE_MS = 280;

type Props = {
  /** Local `file://` or remote HTTPS */
  uri: string;
  width?: number;
  height?: number;
  /** Cap longest side; defaults to 260. Should match chat bubble max width. */
  maxWidth?: number;
  /** Cap taller images (portrait). */
  maxHeight?: number;
  /** Show dim overlay + spinner while uploading */
  sendingOverlay?: boolean;
  /** Open full viewer (skip while sending) */
  onOpen?: () => void;
  /**
   * When set with `onOpen`, first tap waits for a possible second tap.
   * Second tap within the window triggers quick reply instead of opening the viewer.
   */
  onQuickReplyDoubleTap?: () => void;
  /** Shown bottom-right on the image (e.g. sent time), like common chat apps */
  timeOverlay?: string;
  timeOverlayVariant?: 'incoming' | 'outgoing';
};

const DEFAULT_MAX_W = 260;
const DEFAULT_MAX_H = 280;

function fitImageBox(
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
  return { w: maxW, h: Math.min(maxH, maxW * 0.75) };
}

/** expo-image can fail on web (CORS / canvas); `<img>` via RN Image is more reliable for HTTPS media. */
function ChatImage({
  uri,
  style,
  onLoad,
  onError,
}: {
  uri: string;
  style: object;
  onLoad: () => void;
  onError: () => void;
}) {
  if (Platform.OS === 'web') {
    return (
      <RNImage
        source={{ uri }}
        style={style}
        resizeMode="contain"
        onLoad={onLoad}
        onError={onError}
        accessibilityLabel="Chat image"
        // RN Web forwards to <img crossOrigin> — helps some R2/CDN setups
        {...({ crossOrigin: 'anonymous' } as object)}
      />
    );
  }
  return (
    <ExpoImage
      source={{ uri }}
      style={style}
      contentFit="contain"
      transition={200}
      onLoad={onLoad}
      onError={onError}
      accessibilityLabel="Chat image"
    />
  );
}

export function ImageMessageBubble({
  uri,
  width,
  height,
  maxWidth = DEFAULT_MAX_W,
  maxHeight = DEFAULT_MAX_H,
  sendingOverlay = false,
  onOpen,
  onQuickReplyDoubleTap,
  timeOverlay,
  timeOverlayVariant = 'incoming',
}: Props) {
  const safeUri = useMemo(() => sanitizePublicMediaUrl(uri) || uri, [uri]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(() => !safeUri || safeUri.length < 4);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapCount = useRef(0);

  const { w: boxW, h: boxH } = useMemo(
    () => fitImageBox(width, height, maxWidth, maxHeight),
    [width, height, maxWidth, maxHeight]
  );

  useEffect(() => {
    setFailed(!safeUri || safeUri.length < 4);
    setLoaded(false);
  }, [safeUri]);

  const clearTimer = () => {
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const handlePress = () => {
    if (sendingOverlay || !onOpen) return;
    if (!onQuickReplyDoubleTap) {
      onOpen();
      return;
    }
    tapCount.current += 1;
    if (tapCount.current >= 2) {
      clearTimer();
      tapCount.current = 0;
      replyHapticLight();
      onQuickReplyDoubleTap();
      return;
    }
    clearTimer();
    tapTimer.current = setTimeout(() => {
      tapCount.current = 0;
      onOpen();
      tapTimer.current = null;
    }, DOUBLE_MS);
  };

  if (failed) {
    return (
      <View style={[styles.wrap, styles.errorWrap, { width: boxW, height: boxH }]}>
        <View style={styles.errorInner}>
          <View style={styles.errorGlyph}>
            <ImageOff color="#64748b" size={28} strokeWidth={1.8} />
          </View>
          <Text style={styles.errorTitle}>{"Couldn't load image"}</Text>
          <Text style={styles.errorHint} numberOfLines={2}>
            Check your connection or media URL. Pull to refresh messages after fixing R2/CORS.
          </Text>
        </View>
      </View>
    );
  }

  return (
    <Pressable
      style={[styles.wrap, { width: boxW, height: boxH }]}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={onOpen ? 'View image' : 'Image'}
    >
      {!loaded ? <View style={styles.loader} /> : null}
      <ChatImage
        uri={safeUri}
        style={[styles.img, { opacity: loaded ? 1 : 0 }]}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
      {sendingOverlay ? (
        <View style={[styles.overlay, styles.overlayNoPointer]}>
          <View style={styles.overlayTint} />
          <View style={styles.overlayCenter}>
            <Text style={styles.overlayLabel}>Sending…</Text>
          </View>
        </View>
      ) : null}
      {timeOverlay && !sendingOverlay ? (
        <View style={[styles.timeChip, styles.overlayNoPointer]} pointerEvents="none">
          <Text
            style={[
              styles.timeChipText,
              timeOverlayVariant === 'outgoing' && styles.timeChipTextOutgoing,
            ]}
          >
            {timeOverlay}
          </Text>
        </View>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    borderRadius: 8,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
  },
  img: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#f1f5f9',
  },
  loader: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
  },
  errorWrap: {
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.45)',
    backgroundColor: '#f8fafc',
  },
  errorInner: {
    flex: 1,
    padding: 14,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 8,
  },
  errorGlyph: {
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  errorTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  errorHint: {
    fontSize: 12,
    fontWeight: '500',
    color: '#64748b',
    textAlign: 'center',
    lineHeight: 16,
    paddingHorizontal: 8,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
  },
  overlayNoPointer: {
    pointerEvents: 'none',
  },
  overlayTint: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
  },
  overlayCenter: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    zIndex: 1,
  },
  overlayLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#f8fafc',
  },
  timeChip: {
    position: 'absolute',
    right: 6,
    bottom: 6,
    zIndex: 2,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 6,
    backgroundColor: 'rgba(11, 20, 26, 0.42)',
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
