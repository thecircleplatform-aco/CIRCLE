import { StyleSheet, type ViewStyle } from 'react-native';

import { CHAT_BUBBLE, type ChatBubbleTokens } from './chatBubbleTheme';

/** Telegram-style tail corner (one sharper corner per side). */
export const BUBBLE_TAIL_RADIUS = 5;

export type BubbleSide = 'incoming' | 'outgoing';

export function bubbleCornerRadii(side: BubbleSide, radius: number): ViewStyle {
  const r = Math.max(18, Math.min(24, radius));
  if (side === 'incoming') {
    return {
      borderTopLeftRadius: BUBBLE_TAIL_RADIUS,
      borderTopRightRadius: r,
      borderBottomRightRadius: r,
      borderBottomLeftRadius: r,
    };
  }
  return {
    borderTopLeftRadius: r,
    borderTopRightRadius: r,
    borderBottomLeftRadius: r,
    borderBottomRightRadius: BUBBLE_TAIL_RADIUS,
  };
}

export function buildChatBubbleSkin(
  side: BubbleSide,
  tokens: ChatBubbleTokens,
  radius: number
): ViewStyle[] {
  const corners = bubbleCornerRadii(side, radius);
  const bg = side === 'incoming' ? tokens.incomingBg : tokens.outgoingBg;
  const borderColor = side === 'incoming' ? tokens.incomingBorder : tokens.outgoingBorder;
  const showBorder = Boolean(borderColor && borderColor !== 'transparent');

  return [
    {
      alignSelf: side === 'outgoing' ? 'flex-end' : 'flex-start',
      flexGrow: 0,
      flexShrink: 1,
      maxWidth: '100%',
      backgroundColor: bg,
      opacity: 1,
      paddingVertical: CHAT_BUBBLE.padV,
      paddingHorizontal: CHAT_BUBBLE.padH,
      borderWidth: showBorder ? StyleSheet.hairlineWidth : 0,
      borderColor: showBorder ? borderColor : 'transparent',
      minWidth: 0,
      ...corners,
      ...chatBubbleFlatExtras,
    },
  ];
}

export const chatBubbleFlatExtras: ViewStyle = {
  elevation: 0,
  boxShadow: 'none',
  shadowOpacity: 0,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: 0 },
  shadowColor: 'transparent',
};
