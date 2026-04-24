import { Video, ResizeMode } from '../lib/expoAv';
import { Film } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';

const DEFAULT_MAX_W = 260;
const DEFAULT_MAX_H = 280;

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

type Props = {
  uri: string;
  width?: number;
  height?: number;
  maxWidth?: number;
  maxHeight?: number;
  sendingOverlay?: boolean;
  timeOverlay?: string;
  timeOverlayVariant?: 'incoming' | 'outgoing';
  receiptDotColor?: string;
};

export function VideoMessageBubble({
  uri,
  width,
  height,
  maxWidth = DEFAULT_MAX_W,
  maxHeight = DEFAULT_MAX_H,
  sendingOverlay = false,
  timeOverlay,
  timeOverlayVariant = 'incoming',
  receiptDotColor,
}: Props) {
  const safeUri = useMemo(() => sanitizePublicMediaUrl(uri) || uri, [uri]);
  const [error, setError] = useState(false);
  const { w: boxW, h: boxH } = useMemo(
    () => fitMediaBox(width, height, maxWidth, maxHeight),
    [width, height, maxWidth, maxHeight]
  );

  if (!safeUri || error) {
    return (
      <View style={[styles.fallback, { width: boxW, height: Math.max(120, boxH) }]}>
        <Film color="#64748b" size={36} strokeWidth={2} />
        <Text style={styles.fallbackText}>Video unavailable</Text>
      </View>
    );
  }

  return (
    <View style={[styles.wrap, { width: boxW, height: boxH }]}>
      <Video
        source={{ uri: safeUri }}
        style={styles.video}
        useNativeControls
        resizeMode={ResizeMode.CONTAIN}
        isLooping={false}
        shouldPlay={false}
        onError={() => setError(true)}
        accessibilityLabel="Chat video"
      />
      {sendingOverlay ? <View style={styles.overlay} /> : null}
      {timeOverlay && !sendingOverlay ? (
        <View style={[styles.timeChip, styles.timeChipNoHit]} pointerEvents="none">
          {receiptDotColor ? (
            <View style={[styles.receiptDot, { backgroundColor: receiptDotColor }]} />
          ) : null}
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
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#0f172a',
  },
  video: {
    width: '100%',
    height: '100%',
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  fallback: {
    borderRadius: 6,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  fallbackText: {
    fontSize: 13,
    color: '#64748b',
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  receiptDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  timeChipNoHit: {
    pointerEvents: 'none',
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
