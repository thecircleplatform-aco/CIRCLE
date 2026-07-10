import React from 'react';
import { MessageReactionBubbleBar } from '../../../components/chat/MessageReactionBubbleBar';
import type { ChatListMessage } from '../../../lib/circleMessagesApi';

export type ChatReactionBarAnchor = {
  item: ChatListMessage;
  x: number;
  y: number;
};

export type ChatReactionBarOverlayProps = {
  reactionBar: ChatReactionBarAnchor | null;
  darkMode: boolean;
  currentReaction: string | null;
  onPick: (emoji: string) => void;
  onMore: () => void;
  onClose: () => void;
  bubbleRect?: { x: number; y: number; width: number; height: number } | null;
  bubbleSide?: 'incoming' | 'outgoing';
};

/** Floating quick-reaction bar anchored to a long-pressed message bubble. */
export function ChatReactionBarOverlay({
  reactionBar,
  darkMode,
  currentReaction,
  onPick,
  onMore,
  onClose,
  bubbleRect,
  bubbleSide,
}: ChatReactionBarOverlayProps) {
  return (
    <MessageReactionBubbleBar
      visible={reactionBar != null}
      anchorX={reactionBar?.x ?? 0}
      anchorY={reactionBar?.y ?? 0}
      bubbleRect={bubbleRect}
      bubbleSide={bubbleSide}
      darkMode={darkMode}
      currentReaction={currentReaction}
      onPick={onPick}
      onMore={onMore}
      onClose={onClose}
    />
  );
}
