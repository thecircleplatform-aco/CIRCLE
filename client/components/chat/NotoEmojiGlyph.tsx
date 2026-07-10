import React from 'react';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { NOTO_EMOJI_FONT_FAMILY } from '@/lib/notoEmoji';

type Props = {
  emoji: string;
  size?: number;
  /** Clips glyph to a fixed box — use in dense picker grids. */
  compact?: boolean;
  style?: TextStyle;
};

/** Renders a Unicode emoji with Noto/system color emoji font for live picker previews. */
export function NotoEmojiGlyph({ emoji, size = 28, compact = false, style }: Props) {
  const box = compact ? Math.round(size + 6) : undefined;
  const text = (
    <Text
      allowFontScaling={false}
      style={[
        styles.glyph,
        {
          fontSize: size,
          lineHeight: size,
          ...(Platform.OS === 'web'
            ? ({
                fontFamily: NOTO_EMOJI_FONT_FAMILY,
                userSelect: 'none',
                ...(compact
                  ? {
                      transform: [{ scale: 0.88 }],
                      transformOrigin: 'center center',
                    }
                  : null),
              } as object)
            : Platform.OS === 'android'
              ? { fontFamily: NOTO_EMOJI_FONT_FAMILY }
              : null),
        },
        style,
      ]}
    >
      {emoji}
    </Text>
  );
  if (!compact || box == null) return text;
  return (
    <View style={[styles.compactBox, { width: box, height: box }]}>
      {text}
    </View>
  );
}

const styles = StyleSheet.create({
  glyph: {
    textAlign: 'center',
  },
  compactBox: {
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
});
