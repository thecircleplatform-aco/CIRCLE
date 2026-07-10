import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { MentionTextParts } from '../MentionTextParts';
import { normalizePlainMessageBody } from '@/src/chat-kit/bubbles/MessageBubbleKit';

type Props = {
  text: string;
  isOutgoing: boolean;
  textColor: string;
  onMentionPress?: (mentionWithAt: string) => void;
  highlightQuery?: string;
};

export function MediaMessageCaption({
  text,
  isOutgoing,
  textColor,
  onMentionPress,
  highlightQuery,
}: Props) {
  const normalized = useMemo(() => normalizePlainMessageBody(text), [text]);
  if (!normalized) return null;

  return (
    <View style={styles.wrap}>
      <Text style={[styles.text, { color: textColor }]}>
        <MentionTextParts
          text={normalized}
          isOutgoing={isOutgoing}
          onMentionPress={onMentionPress}
          highlightQuery={highlightQuery}
        />
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: 10,
    paddingTop: 6,
    paddingBottom: 2,
  },
  text: {
    fontSize: 15.5,
    lineHeight: 21,
    fontWeight: '400',
  },
});
