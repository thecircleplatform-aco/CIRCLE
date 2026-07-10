import type { ViewStyle } from 'react-native';

import type { ChatListMessage } from '@/lib/circleMessagesApi';
import { isOutgoingChatMessage } from '@/lib/chatBubbleTheme';
import {
  messagesInSameBubbleGroup,
  resolveBubbleGroupPosition,
  telegramBubbleCornerRadii,
  telegramBubbleShowsTail,
  type BubbleGroupPosition,
} from '@/lib/telegramBubbleLayout';

import {
  CHAT_MSG_GAP_NEW_BLOCK,
  CHAT_MSG_GAP_SAME_SENDER,
} from '@/src/chats/constants/chatLayoutConstants';

export type BubbleGroupContext = {
  spacingTop: number;
  bubbleGroupPos: BubbleGroupPosition;
  bubbleShowTail: boolean;
  bubbleCornerStyle: ViewStyle;
  sameSenderAsPrev: boolean;
  sameSenderAsNext: boolean;
  /** Incoming rows: show sender name above the bubble when this message starts a group. */
  showSenderName: boolean;
};

export function bubbleGroupContextForMessage(
  messages: ChatListMessage[],
  index: number,
  userId: string | null,
  opts?: { skipTail?: boolean }
): BubbleGroupContext {
  const item = messages[index];
  const isOutgoing = isOutgoingChatMessage(item, userId);
  const prevItem = index > 0 ? messages[index - 1] : null;
  const nextItem = index < messages.length - 1 ? messages[index + 1] : null;
  const sameSenderAsPrev =
    !!prevItem &&
    isOutgoingChatMessage(prevItem, userId) === isOutgoing &&
    messagesInSameBubbleGroup(prevItem, item, true);
  const sameSenderAsNext =
    !!nextItem &&
    isOutgoingChatMessage(nextItem, userId) === isOutgoing &&
    messagesInSameBubbleGroup(item, nextItem, true);
  const bubbleGroupPos = resolveBubbleGroupPosition(sameSenderAsPrev, sameSenderAsNext);
  const bubbleShowTail = !opts?.skipTail && telegramBubbleShowsTail(bubbleGroupPos);
  const bubbleCornerStyle = telegramBubbleCornerRadii(
    isOutgoing ? 'outgoing' : 'incoming',
    bubbleGroupPos,
    bubbleShowTail
  );
  const spacingTop = prevItem
    ? sameSenderAsPrev
      ? CHAT_MSG_GAP_SAME_SENDER
      : CHAT_MSG_GAP_NEW_BLOCK
    : 0;
  const showSenderName = !isOutgoing && bubbleShowTail;

  return {
    spacingTop,
    bubbleGroupPos,
    bubbleShowTail,
    bubbleCornerStyle,
    sameSenderAsPrev,
    sameSenderAsNext,
    showSenderName,
  };
}
