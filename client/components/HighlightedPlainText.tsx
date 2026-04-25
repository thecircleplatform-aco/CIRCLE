import React, { useMemo } from 'react';
import { Text, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { splitTextForSearchHighlight } from '../lib/splitTextForSearchHighlight';

type Props = {
  text: string;
  /** Raw query; trimming happens inside split helper. */
  highlightQuery: string;
  style?: StyleProp<TextStyle>;
  matchStyle?: StyleProp<TextStyle>;
  selectable?: boolean;
  accessibilityLabel?: string;
  numberOfLines?: number;
  ellipsizeMode?: TextProps['ellipsizeMode'];
};

/** Plain `<Text>` with case-insensitive search matches wrapped in `matchStyle`. */
export function HighlightedPlainText({
  text,
  highlightQuery,
  style,
  matchStyle,
  selectable,
  accessibilityLabel,
  numberOfLines,
  ellipsizeMode,
}: Props) {
  const chunks = useMemo(
    () => splitTextForSearchHighlight(text || '', highlightQuery),
    [text, highlightQuery]
  );
  const q = highlightQuery.trim();
  const outerProps: TextProps = {
    style,
    selectable,
    accessibilityLabel,
    numberOfLines,
    ellipsizeMode,
  };
  if (!q) {
    return <Text {...outerProps}>{text}</Text>;
  }
  return (
    <Text {...outerProps}>
      {chunks.map((c, i) => (
        <Text key={i} style={c.match ? matchStyle : undefined}>
          {c.text}
        </Text>
      ))}
    </Text>
  );
}
