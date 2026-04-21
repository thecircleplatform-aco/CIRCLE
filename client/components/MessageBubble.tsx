import React from 'react';
import { StyleSheet, Text } from 'react-native';

import { MentionTextParts } from './MentionTextParts';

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
  return (
    <Text style={[styles.body, textStyle]}>
      <MentionTextParts text={text || ''} isOutgoing={isOutgoing} onMentionPress={onMentionPress} />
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
  meta: {
    fontSize: 11,
    fontWeight: '500',
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.08,
  },
});
