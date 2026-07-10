import React, { useMemo } from 'react';
import { Platform, Text, type StyleProp, type TextStyle } from 'react-native';

import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';
import { splitMessageTextWithMentionsAndCommands } from '../lib/chatMentionUtils';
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
  /** Fires with `/Rivenn`, `/ghost`, `/ghist`, or `#studio` commands — use to run or prefill. */
  onAgentCommandPress?: (command: string) => void;
  /** In-chat search: case-insensitive substring highlights inside segments. */
  highlightQuery?: string;
  highlightMatchStyle?: StyleProp<TextStyle>;
};

/**
 * Nested `<Text>` fragments for use **inside** a parent `<Text>` so @tokens render like tappable links (blue).
 * Android requires only `Text` nodes (no `Fragment`) as descendants of a parent `Text`.
 */
export function MentionTextParts({
  text,
  isOutgoing,
  plainStyle,
  onMentionPress,
  onAgentCommandPress,
  highlightQuery,
  highlightMatchStyle,
}: Props): React.ReactNode {
  const segments = useMemo(() => splitMessageTextWithMentionsAndCommands(text), [text]);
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

  const commandStyle = useMemo<TextStyle>(
    () => ({
      color: isOutgoing ? CHAT_BUBBLE.mentionLinkOutgoing : CHAT_BUBBLE.mentionLinkIncoming,
      fontWeight: '700',
      ...WEB_LINK_CURSOR,
    }),
    [isOutgoing]
  );

  const nodes = segments.flatMap((seg, i) => {
    const isMention = seg.type === 'mention';
    const isCommand = seg.type === 'agentCommand';
    const base = isMention
      ? ([plainStyle, mentionStyle] as StyleProp<TextStyle>)
      : isCommand
        ? ([plainStyle, commandStyle] as StyleProp<TextStyle>)
        : plainStyle;
    if (!q) {
      return [
        <Text
          key={`seg-${i}`}
          style={base}
          accessibilityRole={
            (isMention && onMentionPress) || (isCommand && onAgentCommandPress) ? 'link' : undefined
          }
          onPress={
            isMention && onMentionPress
              ? () => onMentionPress(seg.value)
              : isCommand && onAgentCommandPress
                ? () => onAgentCommandPress(seg.value)
                : undefined
          }
        >
          {seg.value}
        </Text>,
      ];
    }
    const chunks = splitTextForSearchHighlight(seg.value, q);
    if (chunks.length === 1 && !chunks[0]!.match) {
      return [
        <Text
          key={`seg-${i}`}
          style={base}
          accessibilityRole={
            (isMention && onMentionPress) || (isCommand && onAgentCommandPress) ? 'link' : undefined
          }
          onPress={
            isMention && onMentionPress
              ? () => onMentionPress(seg.value)
              : isCommand && onAgentCommandPress
                ? () => onAgentCommandPress(seg.value)
                : undefined
          }
        >
          {seg.value}
        </Text>,
      ];
    }
    if (isMention || isCommand) {
      return [
        <Text
          key={`seg-${i}`}
          style={base}
          accessibilityRole={
            (isMention && onMentionPress) || (isCommand && onAgentCommandPress) ? 'link' : undefined
          }
          onPress={
            isMention && onMentionPress
              ? () => onMentionPress(seg.value)
              : isCommand && onAgentCommandPress
                ? () => onAgentCommandPress(seg.value)
                : undefined
          }
        >
          {chunks.map((c, j) => (
            <Text key={`m-${j}`} style={c.match ? [base, hl] : base}>
              {c.text}
            </Text>
          ))}
        </Text>,
      ];
    }
    return chunks.map((c, j) => (
      <Text key={`h-${i}-${j}`} style={c.match ? [plainStyle, hl] : plainStyle}>
        {c.text}
      </Text>
    ));
  });

  return nodes.length === 1 ? nodes[0]! : nodes;
}
