import type { ViewStyle } from 'react-native';

export type BubbleGroupPosition = 'single' | 'first' | 'middle' | 'last';

/** Messages from the same sender within this window stack as one bubble group. */
export const TELEGRAM_BUBBLE_GROUP_MS = 6 * 60 * 1000;

/** Large corner radius for bubble edges. */
export const TELEGRAM_BUBBLE_R = 16;
/** Small corner radius for grouped consecutive messages from same sender. */
export const TELEGRAM_BUBBLE_T = 6;

const R = TELEGRAM_BUBBLE_R;
const T = TELEGRAM_BUBBLE_T;

export function messagesInSameBubbleGroup(
  a: { senderId?: string; sentAt: number },
  b: { senderId?: string; sentAt: number },
  sameOutgoing: boolean
): boolean {
  if (!sameOutgoing) return false;
  if (String(a.senderId || '') !== String(b.senderId || '')) return false;
  return Math.abs(a.sentAt - b.sentAt) <= TELEGRAM_BUBBLE_GROUP_MS;
}

export function resolveBubbleGroupPosition(
  sameSenderAsPrev: boolean,
  sameSenderAsNext: boolean
): BubbleGroupPosition {
  if (!sameSenderAsPrev && !sameSenderAsNext) return 'single';
  if (!sameSenderAsPrev && sameSenderAsNext) return 'first';
  if (sameSenderAsPrev && sameSenderAsNext) return 'middle';
  return 'last';
}

/** Mirrors telegram-tt Message.scss grouped corner rules. */
export function telegramBubbleCornerRadii(
  side: 'incoming' | 'outgoing',
  position: BubbleGroupPosition,
  showTail: boolean
): ViewStyle {
  if (side === 'outgoing') {
    switch (position) {
      case 'single':
        return tailOutgoing(showTail);
      case 'first':
        return {
          borderTopLeftRadius: R,
          borderTopRightRadius: R,
          borderBottomLeftRadius: R,
          borderBottomRightRadius: T,
        };
      case 'middle':
        return {
          borderTopLeftRadius: R,
          borderTopRightRadius: T,
          borderBottomLeftRadius: R,
          borderBottomRightRadius: T,
        };
      case 'last':
        return {
          borderTopLeftRadius: R,
          borderTopRightRadius: T,
          borderBottomLeftRadius: showTail ? R + 2 : R,
          borderBottomRightRadius: showTail ? 0 : T,
        };
    }
  }
  switch (position) {
    case 'single':
      return tailIncoming(showTail);
    case 'first':
      return {
        borderTopLeftRadius: R,
        borderTopRightRadius: R,
        borderBottomLeftRadius: T,
        borderBottomRightRadius: R,
      };
    case 'middle':
      return {
        borderTopLeftRadius: T,
        borderTopRightRadius: R,
        borderBottomLeftRadius: T,
        borderBottomRightRadius: R,
      };
    case 'last':
      return {
        borderTopLeftRadius: T,
        borderTopRightRadius: R,
        borderBottomLeftRadius: showTail ? 0 : T,
        borderBottomRightRadius: showTail ? R + 2 : R,
      };
  }
}

function tailIncoming(showTail: boolean): ViewStyle {
  return {
    borderTopLeftRadius: R,
    borderTopRightRadius: R,
    borderBottomLeftRadius: showTail ? 0 : T,
    borderBottomRightRadius: showTail ? R + 2 : R,
  };
}

function tailOutgoing(showTail: boolean): ViewStyle {
  return {
    borderTopLeftRadius: R,
    borderTopRightRadius: R,
    borderBottomLeftRadius: showTail ? R + 2 : R,
    borderBottomRightRadius: showTail ? 0 : T,
  };
}

export function telegramBubbleShowsTail(position: BubbleGroupPosition): boolean {
  return position === 'single' || position === 'last';
}
