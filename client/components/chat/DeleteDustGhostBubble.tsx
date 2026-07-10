import React from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';

import { ChatBubbleWithTail } from '@/src/chat-kit/bubbles/ChatBubbleWithTail';
import type { ChatListMessage } from '@/lib/circleMessagesApi';
import type { BubbleSide } from '@/src/chat-kit/popover/messagePopoverLayout';

import { DeleteDustGhostBody } from './DeleteDustGhostBody';

export type DeleteDustGhostBubbleProps = {
  snapshot: ChatListMessage;
  side: BubbleSide;
  backgroundColor: string;
  borderColor?: string;
  maxWidth?: number;
  cornerRadii?: ViewStyle;
  showTail?: boolean;
  flush?: boolean;
  sticker?: boolean;
  bubbleStyle?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
};

/** Full chat bubble clone for the dust dissolve overlay. */
export function DeleteDustGhostBubble({
  snapshot,
  side,
  backgroundColor,
  borderColor,
  maxWidth,
  cornerRadii,
  showTail = true,
  flush = false,
  sticker = false,
  bubbleStyle,
  children,
}: DeleteDustGhostBubbleProps) {
  return (
    <ChatBubbleWithTail
      side={side}
      backgroundColor={backgroundColor}
      borderColor={borderColor}
      maxWidth={maxWidth}
      cornerRadii={cornerRadii}
      showTail={showTail}
      flush={flush}
      sticker={sticker}
      style={[styles.bubble, bubbleStyle]}
    >
      {children ?? <DeleteDustGhostBody snapshot={snapshot} />}
    </ChatBubbleWithTail>
  );
}

const styles = StyleSheet.create({
  bubble: {
    alignSelf: 'flex-start',
  },
});
