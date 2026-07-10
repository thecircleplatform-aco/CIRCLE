import { Image as ExpoImage } from 'expo-image';

import React, { useEffect, useMemo, useState } from 'react';

import {
  Image as RNImage,
  Platform,
  StyleSheet,
  Text,
  View,
  type ImageStyle,
  type ViewStyle,
} from 'react-native';

import { notoEmojiPickerGifUrl, notoEmojiPreviewUrl } from '@/lib/notoEmoji';

type Props = {
  emoji: string;
  size?: number;
  compact?: boolean;
  /** Exact box = size (composer inline text line). */
  inline?: boolean;
  /** Picker grid: instant 128px PNG + lazy 512px GIF. */
  picker?: boolean;
  /** Picker overlay: skip PNG fetch — glyph is already drawn under this layer. */
  gifOnly?: boolean;
  /** Use Noto animated GIF when available (default true). */
  animated?: boolean;
  style?: ViewStyle;
};

/** Noto Emoji Animation — GIF with static Noto PNG placeholder/fallback. */
export const AnimatedNotoEmoji = React.memo(function AnimatedNotoEmoji({
  emoji,
  size = 28,
  compact = false,
  inline = false,
  picker = false,
  gifOnly = false,
  animated = true,
  style,
}: Props) {
  const [gifFailed, setGifFailed] = useState(false);
  const [pngFailed, setPngFailed] = useState(false);
  const [gifLoaded, setGifLoaded] = useState(false);
  const [pngLoaded, setPngLoaded] = useState(false);

  useEffect(() => {
    setGifFailed(false);
    setPngFailed(false);
    setGifLoaded(false);
    setPngLoaded(false);
  }, [emoji, animated]);

  const box = inline ? Math.round(size) : compact ? Math.round(size + 6) : Math.round(size);
  const wantGif = animated && !gifFailed;
  const skipPng = gifOnly && picker;
  const showGlyphPlaceholder = !pngLoaded && !gifLoaded && !pngFailed;
  const showPng = !skipPng && (!wantGif || !gifLoaded);
  const pngSize = picker || (inline && size <= 32) ? 128 : 512;
  const pngUri = useMemo(() => notoEmojiPreviewUrl(emoji, 'png', pngSize), [emoji, pngSize]);
  const gifUri = useMemo(
    () => (picker ? notoEmojiPickerGifUrl(emoji) : notoEmojiPreviewUrl(emoji, 'gif', 512)),
    [emoji, picker]
  );
  const boxStyle = useMemo(() => ({ width: box, height: box }), [box]);
  const layerStyle = useMemo(
    () => [StyleSheet.absoluteFillObject, styles.image] as ImageStyle[],
    []
  );

  if (skipPng && wantGif && gifFailed) {
    return (
      <View style={[styles.box, inline && styles.inline, boxStyle, style]}>
        <Text allowFontScaling={false} style={[styles.glyphFallback, { fontSize: Math.max(12, size - 2) }]}>
          {emoji}
        </Text>
      </View>
    );
  }

  if (pngFailed && !skipPng) {
    return (
      <View style={[styles.box, inline && styles.inline, boxStyle, style]}>
        <Text allowFontScaling={false} style={[styles.glyphFallback, { fontSize: Math.max(12, size - 2) }]}>
          {emoji}
        </Text>
      </View>
    );
  }

  if (Platform.OS === 'web') {
    return (
      <View
        style={[styles.box, styles.layerHost, inline && styles.inline, boxStyle, style]}
        pointerEvents="none"
      >
        {wantGif ? (
          <>
            {!gifLoaded && !skipPng ? (
              <RNImage
                source={{ uri: pngUri }}
                style={layerStyle}
                resizeMode="contain"
                onError={() => setPngFailed(true)}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              />
            ) : null}
            <RNImage
              source={{ uri: gifUri }}
              style={[layerStyle, !gifLoaded && styles.preloadHidden]}
              resizeMode="contain"
              onLoad={() => setGifLoaded(true)}
              onError={() => setGifFailed(true)}
              accessibilityLabel={emoji}
            />
          </>
        ) : skipPng ? (
          <Text allowFontScaling={false} style={[styles.glyphFallback, { fontSize: Math.max(12, size - 2) }]}>
            {emoji}
          </Text>
        ) : (
          <RNImage
            source={{ uri: pngUri }}
            style={layerStyle}
            resizeMode="contain"
            onError={() => setPngFailed(true)}
            accessibilityLabel={emoji}
          />
        )}
      </View>
    );
  }

  return (
    <View style={[styles.box, styles.layerHost, inline && styles.inline, boxStyle, style]}>
      {showGlyphPlaceholder ? (
        <View pointerEvents="none" style={[StyleSheet.absoluteFillObject, styles.glyphHost]}>
          <Text
            allowFontScaling={false}
            style={[styles.glyphFallback, { fontSize: Math.max(12, Math.round(box * 0.82)) }]}
          >
            {emoji}
          </Text>
        </View>
      ) : null}
      {wantGif ? (
        <>
          {showPng ? (
            <ExpoImage
              pointerEvents="none"
              source={{ uri: pngUri }}
              style={layerStyle}
              contentFit="contain"
              cachePolicy="memory-disk"
              recyclingKey={`${emoji}-png-${pngSize}`}
              transition={0}
              onLoad={() => setPngLoaded(true)}
              onError={() => setPngFailed(true)}
            />
          ) : null}
          <ExpoImage
            pointerEvents="none"
            source={{ uri: gifUri, isAnimated: true }}
            style={[layerStyle, !gifLoaded && styles.preloadHidden]}
            contentFit="contain"
            cachePolicy="memory-disk"
            recyclingKey={`${emoji}-gif-512`}
            transition={0}
            autoplay
            onLoad={() => {
              setGifLoaded(true);
              setPngLoaded(true);
            }}
            onError={() => setGifFailed(true)}
          />
        </>
      ) : (
        <ExpoImage
          pointerEvents="none"
          source={{ uri: pngUri }}
          style={layerStyle}
          contentFit="contain"
          cachePolicy="memory-disk"
          recyclingKey={`${emoji}-png-${pngSize}`}
          transition={0}
          onLoad={() => setPngLoaded(true)}
          onError={() => setPngFailed(true)}
        />
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  box: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  layerHost: {
    position: 'relative',
  },
  inline: {
    alignSelf: 'center',
  },
  image: {
    width: '100%',
    height: '100%',
  },
  preloadHidden: {
    opacity: 0,
  },
  glyphFallback: {
    textAlign: 'center',
    lineHeight: undefined,
  },
  glyphHost: {
    alignItems: 'center',
    justifyContent: 'center',
  },
});
