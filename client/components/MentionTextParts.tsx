import React, { useMemo } from 'react';
import { Platform, Text, type StyleProp, type TextStyle } from 'react-native';

import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { splitMessageTextWithMentions } from '../lib/chatMentionUtils';

const WEB_LINK_CURSOR: TextStyle =
  Platform.OS === 'web' ? ({ cursor: 'pointer' } as TextStyle) : {};

type Props = {
  text: string;
  isOutgoing: boolean;
  /** Merged into every segment so sizes/weights match the bubble (optional). */
  plainStyle?: StyleProp<TextStyle>;
  /** Fires with the full mention including `@`, e.g. `@Kalana_test`. */
  onMentionPress?: (mentionWithAt: string) => void;
};

/**
 * Nested `<Text>` fragments for use **inside** a parent `<Text>` so @tokens render like tappable links (blue).
 */
export function MentionTextParts({ text, isOutgoing, plainStyle, onMentionPress }: Props): React.ReactNode {
  const segments = useMemo(() => splitMessageTextWithMentions(text), [text]);
  const mentionStyle = useMemo<TextStyle>(
    () => ({
      color: isOutgoing ? CHAT_BUBBLE.mentionLinkOutgoing : CHAT_BUBBLE.mentionLinkIncoming,
      fontWeight: '600',
      ...WEB_LINK_CURSOR,
    }),
    [isOutgoing]
  );

  return segments.map((seg, i) => (
    <Text
      key={i}
      style={seg.type === 'mention' ? [plainStyle, mentionStyle] : plainStyle}
      accessibilityRole={seg.type === 'mention' && onMentionPress ? 'link' : undefined}
      onPress={seg.type === 'mention' && onMentionPress ? () => onMentionPress(seg.value) : undefined}
    >
      {seg.value}
    </Text>
  ));
}
