import React, { memo, useMemo } from 'react';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';
import {
  parseComposerOverlayTokens,
  parseTextTokens,
  type ComposerOverlayToken,
  type TextToken,
} from '@/src/shared/composer/textParser';

type BubbleProps = {
  text: string;
  emojiSize: number;
  textStyle?: TextStyle | TextStyle[];
  animated?: boolean;
};

type ComposerProps = {
  text: string;
  emojiSize: number;
  textStyle?: TextStyle | TextStyle[];
  multiline?: boolean;
  emojiPlaying?: boolean;
};

function tokenStyle(token: TextToken, textStyle?: TextStyle | TextStyle[]): TextStyle[] {
  const base = [textStyle].filter(Boolean) as TextStyle[];
  if (token.type === 'bold') return [...base, styles.bold];
  if (token.type === 'italic') return [...base, styles.italic];
  if (token.type === 'strike') return [...base, styles.strike];
  if (token.type === 'code') return [...base, styles.mono];
  if (token.type === 'spoiler') return [...base, styles.spoiler];
  return base;
}

function overlayTokenStyle(
  token: ComposerOverlayToken,
  textStyle?: TextStyle | TextStyle[]
): TextStyle[] {
  const base = [textStyle].filter(Boolean) as TextStyle[];
  if (token.kind === 'delim') return [...base, styles.delimHidden];
  if (token.kind !== 'styled') return base;
  if (token.bold) return [...base, styles.bold];
  if (token.italic) return [...base, styles.italic];
  if (token.strike) return [...base, styles.strike];
  if (token.mono) return [...base, styles.mono];
  if (token.spoiler) return [...base, styles.spoiler];
  return base;
}

function renderToken(
  token: TextToken,
  idx: number,
  textStyle: TextStyle | TextStyle[] | undefined,
  emojiSize: number,
  emojiPlaying: boolean
) {
  if (token.type === 'emoji') {
    return (
      <AnimatedNotoEmoji
        key={`e-${idx}-${token.emoji}`}
        emoji={token.emoji}
        size={emojiSize}
        inline
        animated={emojiPlaying}
      />
    );
  }
  return (
    <Text key={`t-${idx}`} style={tokenStyle(token, textStyle)}>
      {token.text}
    </Text>
  );
}

/** Chat bubble body — formatted text + animated emoji inline. */
export const RichTextBubbleBody = memo(function RichTextBubbleBody({
  text,
  emojiSize,
  textStyle,
  animated = true,
}: BubbleProps) {
  const tokens = useMemo(() => parseTextTokens(text), [text]);
  const hasEmoji = tokens.some((t) => t.type === 'emoji');

  if (!hasEmoji) {
    return (
      <Text style={textStyle}>
        {tokens.map((token, idx) => renderToken(token, idx, textStyle, emojiSize, animated))}
      </Text>
    );
  }

  return (
    <View style={styles.row}>
      {tokens.map((token, idx) => renderToken(token, idx, textStyle, emojiSize, animated))}
    </View>
  );
});

/**
 * Composer overlay — shows formatted text only (*bold* markers hidden).
 * Underlying TextInput holds spaces; user sees this layer.
 */
export const ComposerDraftOverlay = memo(function ComposerDraftOverlay({
  text,
  emojiSize,
  textStyle,
  multiline = false,
  emojiPlaying = true,
}: ComposerProps) {
  const tokens = useMemo(() => parseTextTokens(text), [text]);
  const hasEmoji = tokens.some((t) => t.type === 'emoji');

  if (!hasEmoji) {
    return (
      <Text style={[textStyle, multiline && styles.multilineText]}>
        {tokens.map((token, idx) => renderToken(token, idx, textStyle, emojiSize, emojiPlaying))}
      </Text>
    );
  }

  return (
    <View style={[styles.row, multiline && styles.multilineRow]}>
      {tokens.map((token, idx) => renderToken(token, idx, textStyle, emojiSize, emojiPlaying))}
    </View>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    maxWidth: '100%',
  },
  multilineRow: { alignItems: 'flex-start' },
  multilineText: { flexShrink: 1 },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
  spoiler: {
    backgroundColor: Platform.select({ ios: '#64748b', android: '#475569', default: '#64748b' }),
    color: Platform.select({ ios: '#64748b', android: '#475569', default: '#64748b' }),
    borderRadius: 3,
  },
  delimHidden: {
    color: 'transparent',
    opacity: 0,
  },
});
