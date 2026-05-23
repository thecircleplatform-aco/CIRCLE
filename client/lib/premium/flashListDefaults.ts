import { Platform } from 'react-native';
import type { FlashListProps } from '@shopify/flash-list';

/** Base FlashList tuning for 60fps on mid/low Android. */
export const DEFAULT_FLASH_LIST_PROPS = {
  estimatedItemSize: 72,
  drawDistance: 280,
  removeClippedSubviews: Platform.OS === 'android',
  keyboardShouldPersistTaps: 'handled' as const,
  scrollEventThrottle: 16,
  decelerationRate: 'fast' as const,
  showsVerticalScrollIndicator: false,
  initialNumToRender: 12,
  maxToRenderPerBatch: 8,
  updateCellsBatchingPeriod: 48,
} satisfies Partial<FlashListProps<unknown>>;

/** Chat timelines — taller cells, larger draw buffer. */
export const CHAT_FLASH_LIST_PROPS = {
  ...DEFAULT_FLASH_LIST_PROPS,
  estimatedItemSize: Platform.OS === 'android' ? 96 : 84,
  drawDistance: 420,
  initialNumToRender: 16,
  maxToRenderPerBatch: 10,
  /** Clipping recycled rows on Android causes visible jump when sending fast. */
  removeClippedSubviews: Platform.OS === 'ios',
} satisfies Partial<FlashListProps<unknown>>;

/** Chat list rows (Chats tab). */
export const CHAT_ROW_FLASH_LIST_PROPS = {
  ...DEFAULT_FLASH_LIST_PROPS,
  estimatedItemSize: 76,
  drawDistance: 320,
  initialNumToRender: 14,
  maxToRenderPerBatch: 10,
} satisfies Partial<FlashListProps<unknown>>;
