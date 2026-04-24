import { Image as ExpoImage } from 'expo-image';
import { ImageOff } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Image as RNImage,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { replyHapticLight } from '../lib/haptics';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';

const DOUBLE_MS = 280;

type Props = {
  /** Local `file://` or remote HTTPS */
  uri: string;
  /** When 2+ URLs, shows a horizontal paged image strip in the bubble */
  galleryUris?: string[];
  /** Optional per-slide thumbnail (same length as `galleryUris` when set) */
  galleryThumbnailUris?: string[];
  width?: number;
  height?: number;
  /** Cap longest side; defaults to 260. Should match chat bubble max width. */
  maxWidth?: number;
  /** Cap taller images (portrait). */
  maxHeight?: number;
  /** Show dim overlay + spinner while uploading */
  sendingOverlay?: boolean;
  /** Open full viewer (skip while sending). `slideIndex` is set for multi-image taps. */
  onOpen?: (slideIndex?: number) => void;
  /**
   * When set with `onOpen`, first tap waits for a possible second tap.
   * Second tap within the window triggers quick reply instead of opening the viewer.
   */
  onQuickReplyDoubleTap?: () => void;
  /** Shown on the image (default) or beneath it when `displayMode` is `sticker`. */
  timeOverlay?: string;
  timeOverlayVariant?: 'incoming' | 'outgoing';
  /** 1:1 DMs, outgoing: read-receipt color dot before the time */
  receiptDotColor?: string;
  /** Sticker: transparent chrome (no grey fill); sits on chat wallpaper */
  displayMode?: 'default' | 'sticker';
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
        pointerEvents="none"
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
      pointerEvents="none"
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
  galleryUris,
  galleryThumbnailUris,
  width,
  height,
  maxWidth = DEFAULT_MAX_W,
  maxHeight = DEFAULT_MAX_H,
  sendingOverlay = false,
  onOpen,
  onQuickReplyDoubleTap,
  timeOverlay,
  timeOverlayVariant = 'incoming',
  receiptDotColor,
  displayMode = 'default',
}: Props) {
  const slides = useMemo(() => {
    const g = galleryUris?.filter((u) => typeof u === 'string' && u.trim()) ?? [];
    return g.length >= 2 ? g : null;
  }, [galleryUris]);

  const slideThumbs = useMemo(() => {
    if (!slides || !galleryThumbnailUris?.length) return null;
    return slides.map((u, i) => galleryThumbnailUris[i] || u);
  }, [slides, galleryThumbnailUris]);

  const safeUri = useMemo(() => sanitizePublicMediaUrl(uri) || uri, [uri]);
  const [loaded, setLoaded] = useState(false);
  const [failed, setFailed] = useState(() => {
    if (galleryUris && galleryUris.filter((u) => typeof u === 'string' && u.trim()).length >= 2) {
      return false;
    }
    const s = sanitizePublicMediaUrl(uri) || uri;
    return !s || s.length < 4;
  });
  const [activeSlide, setActiveSlide] = useState(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapCount = useRef(0);
  const pendingOpenSlide = useRef(0);

  const { w: boxW, h: boxH } = useMemo(
    () => fitImageBox(width, height, maxWidth, maxHeight),
    [width, height, maxWidth, maxHeight]
  );

  useEffect(() => {
    if (slides && slides.length >= 2) {
      setFailed(false);
      setLoaded(false);
      return;
    }
    setFailed(!safeUri || safeUri.length < 4);
    setLoaded(false);
  }, [safeUri, slides]);

  useEffect(() => {
    setActiveSlide(0);
  }, [slides ? slides.join('|') : '']);

  const clearTimer = () => {
    if (tapTimer.current) {
      clearTimeout(tapTimer.current);
      tapTimer.current = null;
    }
  };

  useEffect(() => () => clearTimer(), []);

  const fireOpen = useCallback(
    (slideIndex: number) => {
      if (sendingOverlay || !onOpen) return;
      if (!onQuickReplyDoubleTap) {
        onOpen(slides ? slideIndex : undefined);
        return;
      }
      if (pendingOpenSlide.current !== slideIndex && tapCount.current > 0) {
        clearTimer();
        tapCount.current = 0;
      }
      pendingOpenSlide.current = slideIndex;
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
        onOpen(slides ? pendingOpenSlide.current : undefined);
        tapTimer.current = null;
      }, DOUBLE_MS);
    },
    [onOpen, onQuickReplyDoubleTap, sendingOverlay, slides]
  );

  const handlePress = () => fireOpen(0);

  const onCarouselScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      if (!slides?.length) return;
      const x = e.nativeEvent.contentOffset.x;
      const i = Math.round(x / boxW);
      setActiveSlide(Math.min(Math.max(0, i), slides.length - 1));
    },
    [boxW, slides]
  );

  const isSticker = displayMode === 'sticker';
  const wrapStyle = [styles.wrap, { width: boxW, height: boxH }, isSticker && styles.wrapSticker];
  const imgStyle = [styles.img, isSticker && styles.imgSticker, { opacity: loaded ? 1 : 0 }];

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

  if (slides && slides.length >= 2) {
    return (
      <View style={[wrapStyle]}>
        <ScrollView
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator
          decelerationRate="fast"
          keyboardShouldPersistTaps="handled"
          style={{ width: boxW, height: boxH }}
          onScroll={onCarouselScroll}
          onMomentumScrollEnd={onCarouselScroll}
          scrollEventThrottle={16}
        >
          {slides.map((slideUri, slideIndex) => {
            const displayUri = sanitizePublicMediaUrl(slideUri) || slideUri;
            const thumbUri = slideThumbs?.[slideIndex]
              ? sanitizePublicMediaUrl(slideThumbs[slideIndex]) || slideThumbs[slideIndex]
              : displayUri;
            return (
              <Pressable
                key={`${slideIndex}-${displayUri}`}
                style={{ width: boxW, height: boxH }}
                onPress={() => fireOpen(slideIndex)}
                accessibilityRole="button"
                accessibilityLabel={`View image ${slideIndex + 1} of ${slides.length}`}
              >
                <ChatImage
                  uri={thumbUri}
                  style={[styles.img, StyleSheet.absoluteFillObject]}
                  onLoad={() => setLoaded(true)}
                  onError={() => {
                    /* keep other slides visible; avoid blanking whole album */
                  }}
                />
              </Pressable>
            );
          })}
        </ScrollView>
        {!loaded ? <View style={styles.loader} /> : null}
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
        <View style={[styles.dotsRow, styles.overlayNoPointer]} pointerEvents="none">
          {slides.map((_, i) => (
            <View
              key={i}
              style={[styles.dot, i > 0 && styles.dotGap, i === activeSlide && styles.dotActive]}
            />
          ))}
        </View>
      </View>
    );
  }

  const showTimeBelowSticker =
    isSticker && !sendingOverlay && (Boolean(timeOverlay) || Boolean(receiptDotColor));
  const overlayTimeChip =
    !showTimeBelowSticker && timeOverlay && !sendingOverlay ? (
      <View style={[styles.timeChip, styles.overlayNoPointer]} pointerEvents="none">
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
    ) : null;

  const imagePressable = (
    <Pressable
      style={wrapStyle}
      onPress={handlePress}
      accessibilityRole="button"
      accessibilityLabel={onOpen ? 'View image' : 'Image'}
    >
      {!loaded ? <View style={[styles.loader, isSticker && styles.loaderSticker]} /> : null}
      <ChatImage
        uri={safeUri}
        style={imgStyle}
        onLoad={() => setLoaded(true)}
        onError={() => setFailed(true)}
      />
      {sendingOverlay ? (
        <View style={[styles.overlay, styles.overlayNoPointer, styles.overlayAboveMedia]}>
          <View style={styles.overlayTint} />
          <View style={styles.overlayCenter}>
            <Text style={styles.overlayLabel}>Sending…</Text>
          </View>
        </View>
      ) : null}
      {overlayTimeChip}
    </Pressable>
  );

  if (showTimeBelowSticker) {
    return (
      <View
        style={[
          styles.stickerColumn,
          {
            width: boxW,
            alignSelf: timeOverlayVariant === 'outgoing' ? 'flex-end' : 'flex-start',
          },
        ]}
      >
        {imagePressable}
        <View
          pointerEvents="none"
          style={[
            styles.stickerMetaRow,
            timeOverlayVariant === 'outgoing'
              ? styles.stickerMetaRowOutgoing
              : styles.stickerMetaRowIncoming,
          ]}
        >
          {receiptDotColor ? (
            <View style={[styles.stickerMetaDot, { backgroundColor: receiptDotColor }]} />
          ) : null}
          {timeOverlay ? (
            <Text
              numberOfLines={1}
              style={[
                styles.stickerMetaText,
                timeOverlayVariant === 'outgoing' && styles.stickerMetaTextOutgoing,
              ]}
            >
              {timeOverlay}
            </Text>
          ) : null}
        </View>
      </View>
    );
  }

  return imagePressable;
}

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#f1f5f9',
  },
  wrapSticker: {
    backgroundColor: 'transparent',
    borderRadius: 0,
    overflow: 'visible',
  },
  img: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#f1f5f9',
  },
  imgSticker: {
    backgroundColor: 'transparent',
  },
  loader: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f1f5f9',
  },
  loaderSticker: {
    backgroundColor: 'transparent',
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
  /** Web: keep “Sending…” above the image layer inside small sticker tiles. */
  overlayAboveMedia: {
    zIndex: 4,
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
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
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
  dotsRow: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 8,
    flexDirection: 'row',
    justifyContent: 'center',
    alignItems: 'center',
    zIndex: 3,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(248, 250, 252, 0.35)',
  },
  dotGap: {
    marginLeft: 5,
  },
  dotActive: {
    backgroundColor: 'rgba(248, 250, 252, 0.95)',
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  stickerColumn: {
    flexDirection: 'column',
    alignItems: 'stretch',
  },
  stickerMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 3,
    gap: 4,
    minHeight: 13,
  },
  stickerMetaRowIncoming: {
    justifyContent: 'flex-start',
  },
  stickerMetaRowOutgoing: {
    justifyContent: 'flex-end',
  },
  stickerMetaDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  stickerMetaText: {
    fontSize: 10,
    fontWeight: '500',
    color: CHAT_BUBBLE.metaIncoming,
    letterSpacing: 0.02,
    fontVariant: ['tabular-nums'],
  },
  stickerMetaTextOutgoing: {
    color: CHAT_BUBBLE.metaOutgoing,
  },
});
