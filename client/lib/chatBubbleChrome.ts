import { Platform, StyleSheet, type ViewStyle } from 'react-native';

import { CHAT_BUBBLE, type ChatBubbleTokens } from './chatBubbleTheme';

export const BUBBLE_BODY_RADIUS = CHAT_BUBBLE.radius;

/** @deprecated Tail is a separate wedge — kept for callers that read corner helpers. */
export const BUBBLE_TAIL_RADIUS = 4;

export const BUBBLE_MAIN_RADIUS_MIN = 4;
export const BUBBLE_MAIN_RADIUS_MAX = 16;

export type BubbleSide = 'incoming' | 'outgoing';

export function bubbleCornerRadii(side: BubbleSide, radius: number = BUBBLE_BODY_RADIUS): ViewStyle {
  const r = Math.max(BUBBLE_MAIN_RADIUS_MIN, Math.min(BUBBLE_MAIN_RADIUS_MAX, radius));
  return {
    borderTopLeftRadius: r,
    borderTopRightRadius: r,
    borderBottomLeftRadius: r,
    borderBottomRightRadius: r,
  };
}

export const chatBubbleFlatExtras: ViewStyle = {
  elevation: 0,
  boxShadow: 'none',
  shadowOpacity: 0,
  shadowRadius: 0,
  shadowOffset: { width: 0, height: 0 },
  shadowColor: 'transparent',
};

/** Subtle lift on native when bubbles are borderless (web stays flat). */
export function chatBubbleSurfaceExtras(options?: {
  darkMode?: boolean;
  bordered?: boolean;
}): ViewStyle {
  if (options?.bordered || Platform.OS === 'web') return chatBubbleFlatExtras;
  const dark = options?.darkMode ?? false;
  return {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: dark ? 0.3 : 0.07,
    shadowRadius: dark ? 2.5 : 4,
    elevation: dark ? 2 : 1,
  };
}

export function buildChatBubbleSkin(
  side: BubbleSide,
  tokens: ChatBubbleTokens,
  radius: number = BUBBLE_BODY_RADIUS,
  options?: { darkMode?: boolean }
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
      ...chatBubbleSurfaceExtras({ darkMode: options?.darkMode, bordered: showBorder }),
    },
  ];
}

export const chatBubbleKitExtras = chatBubbleFlatExtras;
