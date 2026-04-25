import React, { useMemo } from 'react';
import { Platform, Text, type StyleProp, type TextStyle } from 'react-native';

import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { splitMessageTextWithMentions } from '../lib/chatMentionUtils';
import { splitTextForSearchHighlight } from '../lib/splitTextForSearchHighlight';

const WEB_LINK_CURSOR: TextStyle =
  Platform.OS === 'web' ? ({ cursor: 'pointer' } as TextStyle) : {};

type Props = {
  text: string;
  isOutgoing: boolean;
  /** Merged into every segment so sizes/weights match the bubble (optional). */
  plainStyle?: StyleProp<TextStyle>;
  /** Fires with the full mention including `@`, e.g. `@Kalana_test`. */
  onMentionPress?: (mentionWithAt: string) => void;
  /** In-chat search: case-insensitive substring highlights inside segments. */
  highlightQuery?: string;
  highlightMatchStyle?: StyleProp<TextStyle>;
};

/**
 * Nested `<Text>` fragments for use **inside** a parent `<Text>` so @tokens render like tappable links (blue).
 */
export function MentionTextParts({
  text,
  isOutgoing,
  plainStyle,
  onMentionPress,
  highlightQuery,
  highlightMatchStyle,
}: Props): React.ReactNode {
  const segments = useMemo(() => splitMessageTextWithMentions(text), [text]);
  const mentionStyle = useMemo<TextStyle>(
    () => ({
      color: isOutgoing ? CHAT_BUBBLE.mentionLinkOutgoing : CHAT_BUBBLE.mentionLinkIncoming,
      fontWeight: '600',
      ...WEB_LINK_CURSOR,
    }),
    [isOutgoing]
  );

  const q = (highlightQuery || '').trim();
  const defaultHl = useMemo<TextStyle>(
    () => ({
      backgroundColor: isOutgoing ? 'rgba(253, 224, 71, 0.92)' : 'rgba(250, 204, 21, 0.42)',
      color: isOutgoing ? '#0f172a' : undefined,
      borderRadius: 3,
      overflow: 'hidden',
    }),
    [isOutgoing]
  );
  const hl = highlightMatchStyle ?? defaultHl;

  return segments.map((seg, i) => {
    const isMention = seg.type === 'mention';
    const base = isMention ? ([plainStyle, mentionStyle] as StyleProp<TextStyle>) : plainStyle;
    if (!q) {
      return (
        <Text
          key={i}
          style={base}
          accessibilityRole={isMention && onMentionPress ? 'link' : undefined}
          onPress={isMention && onMentionPress ? () => onMentionPress(seg.value) : undefined}
        >
          {seg.value}
        </Text>
      );
    }
    const chunks = splitTextForSearchHighlight(seg.value, q);
    if (chunks.length === 1 && !chunks[0]!.match) {
      return (
        <Text
          key={i}
          style={base}
          accessibilityRole={isMention && onMentionPress ? 'link' : undefined}
          onPress={isMention && onMentionPress ? () => onMentionPress(seg.value) : undefined}
        >
          {seg.value}
        </Text>
      );
    }
    if (isMention) {
      return (
        <Text
          key={i}
          style={base}
          accessibilityRole={onMentionPress ? 'link' : undefined}
          onPress={onMentionPress ? () => onMentionPress(seg.value) : undefined}
        >
          {chunks.map((c, j) => (
            <Text key={j} style={c.match ? [base, hl] : base}>
              {c.text}
            </Text>
          ))}
        </Text>
      );
    }
    return (
      <React.Fragment key={i}>
        {chunks.map((c, j) => (
          <Text key={`${i}-${j}`} style={c.match ? [plainStyle, hl] : plainStyle}>
            {c.text}
          </Text>
        ))}
      </React.Fragment>
    );
  });
}
