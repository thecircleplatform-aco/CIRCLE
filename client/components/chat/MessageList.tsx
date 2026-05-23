import React, { forwardRef } from 'react';
import type { FlashList, FlashListProps } from '@shopify/flash-list';

import {
  PremiumFlashList,
  type PremiumFlashListProps,
} from '../premium/PremiumFlashList';

export type MessageListProps<T> = PremiumFlashListProps<T>;

function MessageListInner<T>(
  props: MessageListProps<T>,
  ref: React.Ref<FlashList<T>>
) {
  return <PremiumFlashList ref={ref} variant="chat" {...props} />;
}

/** High-performance chat timeline (FlashList + tuned draw distance). */
export const MessageList = forwardRef(MessageListInner) as <T>(
  props: MessageListProps<T> & { ref?: React.Ref<FlashList<T>> }
) => React.ReactElement | null;

export type { FlashListProps };
