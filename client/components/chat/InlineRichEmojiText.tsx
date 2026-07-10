import React, { memo, useMemo } from 'react';
import { Platform, StyleSheet, Text, View, type TextStyle } from 'react-native';

import { buildInlineAtoms } from '@/lib/inlineMessageSegments';
import { AnimatedNotoEmoji } from './AnimatedNotoEmoji';

type Props = {
  text: string;
  /** Emoji render size (inline box). Text uses `fontSize`/`lineHeight` from style. */
  emojiSize: number;
  textStyle?: TextStyle | TextStyle[];
  /** Extra style for the wrapping row (padding etc). */
  containerStyle?: object;
  /** Animate emojis (default true). */
  animated?: boolean;
  /** Composer overlay: single Text parent so lines wrap with the hidden TextInput. */
  multiline?: boolean;
};

function atomTextStyle(
  atom: { bold?: boolean; italic?: boolean; strike?: boolean; mono?: boolean },
  textStyle?: TextStyle | TextStyle[]
) {
  return [
    textStyle,
    atom.bold ? styles.bold : null,
    atom.italic ? styles.italic : null,
    atom.strike ? styles.strike : null,
    atom.mono ? styles.mono : null,
  ];
}

/**
 * Renders a message string with:
 *  - animated Noto emojis anywhere (even inside a paragraph)
 *  - Telegram-style markdown (`*bold*`, `_italic_`, `~strike~`, `` `mono` ``)
 * Shared by chat bubbles and the composer typing bar so both match.
 */
export const InlineRichEmojiText = memo(function InlineRichEmojiText({
  text,
  emojiSize,
  textStyle,
  containerStyle,
  animated = true,
  multiline = false,
}: Props) {
  const atoms = useMemo(() => buildInlineAtoms(text), [text]);
  const hasEmoji = atoms.some((a) => a.kind === 'emoji');

  if (!hasEmoji) {
    return (
      <Text style={[textStyle, containerStyle, multiline && styles.multilineText]}>
        {atoms.map((atom, idx) => {
          if (atom.kind !== 'text') return null;
          return (
            <Text key={`t-${idx}`} style={atomTextStyle(atom, textStyle)}>
              {atom.text}
            </Text>
          );
        })}
      </Text>
    );
  }

  return (
    <View style={[styles.row, containerStyle, multiline && styles.multilineRow]}>
      {atoms.map((atom, idx) => {
        if (atom.kind === 'emoji') {
          return (
            <AnimatedNotoEmoji
              key={`e-${idx}-${atom.emoji}`}
              emoji={atom.emoji}
              size={emojiSize}
              inline
              animated={animated}
            />
          );
        }
        return (
          <Text key={`t-${idx}`} style={atomTextStyle(atom, textStyle)}>
            {atom.text}
          </Text>
        );
      })}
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
  multilineRow: {
    alignItems: 'flex-start',
  },
  multilineText: {
    flexShrink: 1,
  },
  bold: { fontWeight: '700' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: {
    fontFamily: Platform.select({ ios: 'Menlo', android: 'monospace', default: 'monospace' }),
  },
});
