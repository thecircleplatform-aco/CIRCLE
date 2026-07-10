import React from 'react';

import { MessageBubbleKit, type MessageBubbleKitProps } from '@/src/chat-kit/bubbles/MessageBubbleKit';

export function TextBubble(props: MessageBubbleKitProps) {
  return <MessageBubbleKit {...props} />;
}
