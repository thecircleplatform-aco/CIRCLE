import React, { memo } from 'react';
import { StyleSheet, Text } from 'react-native';

import { MentionTextParts } from './MentionTextParts';
import { parseInlineRichText } from '../src/shared/composer/richText';

/** Collapse IME / paste noise; trim ends so newline-only bodies don’t reserve a tall Text block. */
export function normalizePlainMessageBody(raw: string | undefined): string {
  return (raw ?? '')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .trim();
}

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
  /** Tap `/eddie` or `/ghost` in a bubble to prefill the composer. */
  onAgentCommandPress?: (command: string) => void;
  /** Lowercased or raw query; MentionTextParts trims for matching. */
  highlightQuery?: string;
};

function MessageBubbleInner({
  text,
  time,
  isOutgoing,
  edited = false,
  showInlineMeta = true,
  textStyle,
  metaIncomingColor,
  metaOutgoingColor,
  onMentionPress,
  onAgentCommandPress,
  highlightQuery,
}: Props) {
  const normalized = normalizePlainMessageBody(text);
  const richParts = parseInlineRichText(normalized);

  if (!showInlineMeta && normalized.length === 0) {
    return null;
  }

  return (
    <Text style={[styles.body, isOutgoing ? styles.bodyAlignOutgoing : styles.bodyAlignIncoming, textStyle]}>
      {normalized.length > 0
        ? richParts.map((part, idx) => (
            <Text
              key={`${part.text}-${idx}`}
              style={[
                part.bold ? styles.bold : null,
                part.italic ? styles.italic : null,
                part.strike ? styles.strike : null,
                part.mono ? styles.mono : null,
              ]}
            >
              <MentionTextParts
                text={part.text || ''}
                isOutgoing={isOutgoing}
                onMentionPress={onMentionPress}
                onAgentCommandPress={onAgentCommandPress}
                highlightQuery={highlightQuery}
              />
            </Text>
          ))
        : null}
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

export const MessageBubble = memo(MessageBubbleInner);

const styles = StyleSheet.create({
  body: {
    fontSize: 16,
    lineHeight: 22,
    maxWidth: '100%',
    flexShrink: 1,
  },
  bodyAlignIncoming: {
    textAlign: 'left',
  },
  bodyAlignOutgoing: {
    textAlign: 'right',
  },
  bold: { fontWeight: '800' },
  italic: { fontStyle: 'italic' },
  strike: { textDecorationLine: 'line-through' },
  mono: { fontFamily: 'monospace' },
  meta: {
    fontSize: 10,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.04,
    opacity: 0.72,
  },
});
