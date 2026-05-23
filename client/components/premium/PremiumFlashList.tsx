import { FlashList, type FlashListProps } from '@shopify/flash-list';
import React, { forwardRef } from 'react';

import {
  CHAT_FLASH_LIST_PROPS,
  CHAT_ROW_FLASH_LIST_PROPS,
  DEFAULT_FLASH_LIST_PROPS,
} from '../../lib/premium/flashListDefaults';

export type PremiumFlashListVariant = 'default' | 'chat' | 'chatRow';

const VARIANT_DEFAULTS: Record<PremiumFlashListVariant, Partial<FlashListProps<unknown>>> = {
  default: DEFAULT_FLASH_LIST_PROPS,
  chat: CHAT_FLASH_LIST_PROPS,
  chatRow: CHAT_ROW_FLASH_LIST_PROPS,
};

export type PremiumFlashListProps<T> = FlashListProps<T> & {
  variant?: PremiumFlashListVariant;
};

function PremiumFlashListInner<T>(
  { variant = 'default', estimatedItemSize, ...rest }: PremiumFlashListProps<T>,
  ref: React.Ref<FlashList<T>>
) {
  const defaults = VARIANT_DEFAULTS[variant];
  return (
    <FlashList
      ref={ref}
      {...defaults}
      estimatedItemSize={estimatedItemSize ?? defaults.estimatedItemSize ?? 72}
      {...rest}
    />
  );
}

export const PremiumFlashList = forwardRef(PremiumFlashListInner) as <T>(
  props: PremiumFlashListProps<T> & { ref?: React.Ref<FlashList<T>> }
) => React.ReactElement | null;
