import React from 'react';
import { StyleSheet, View, type StyleProp, type TextStyle } from 'react-native';

import { HighlightedPlainText } from '@/components/HighlightedPlainText';
import { AnimatedNotoEmoji } from '@/components/chat/AnimatedNotoEmoji';

type Props = {
  text: string;
  textStyle?: StyleProp<TextStyle>;
  highlightQuery?: string;
  matchStyle?: StyleProp<TextStyle>;
};

/** Deleted row — animated tomb + italic copy (same footprint as plain tombstone text). */
export function DeletedMessageTombstone({
  text,
  textStyle,
  highlightQuery = '',
  matchStyle,
}: Props) {
  return (
    <View style={styles.row}>
      <AnimatedNotoEmoji emoji="🪦" size={16} inline compact animated />
      <HighlightedPlainText
        text={text}
        highlightQuery={highlightQuery}
        style={[styles.text, textStyle]}
        matchStyle={matchStyle}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    maxWidth: '100%',
  },
  text: {
    flexShrink: 1,
    fontSize: 15,
    lineHeight: 20,
  },
});
