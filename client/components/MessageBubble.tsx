import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { MentionTextParts } from './MentionTextParts';
import { parseInlineRichText } from '../src/shared/composer/richText';

type Props = {
  text?: string;
  time: string;
  isOutgoing: boolean;
  edited?: boolean;
  showInlineMeta?: boolean;
  textStyle?: object;
  metaIncomingColor: string;
  metaOutgoingColor: string;
  onMentionPress?: (mentionWithAt: string) => void;
};

export function MessageBubble({
  text,
  time,
  isOutgoing,
  edited = false,
  showInlineMeta = true,
  textStyle,
  metaIncomingColor,
  metaOutgoingColor,
  onMentionPress,
}: Props) {
  const richParts = parseInlineRichText(text || '');
  return (
    <Text style={[styles.body, textStyle]}>
      {richParts.map((part, idx) => (
        <Text
          key={`${part.text}-${idx}`}
          style={[
            part.bold ? styles.bold : null,
            part.italic ? styles.italic : null,
            part.strike ? styles.strike : null,
            part.mono ? styles.mono : null,
          ]}
        >
          <MentionTextParts text={part.text || ''} isOutgoing={isOutgoing} onMentionPress={onMentionPress} />
        </Text>
      ))}
      {showInlineMeta ? (
        <Text
          style={[
            styles.meta,
            {
              color: isOutgoing ? metaOutgoingColor : metaIncomingColor,
            },
          ]}
        >
          {'\u00A0\u00A0'}
          {edited ? 'edited · ' : ''}
          {time}
        </Text>
      ) : null}
    </Text>
  );
}

const styles = StyleSheet.create({
  body: {
    fontSize: 14,
    lineHeight: 20,
    maxWidth: '100%',
  },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: { fontFamily: 'monospace' },
  meta: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.08,
  },
});
