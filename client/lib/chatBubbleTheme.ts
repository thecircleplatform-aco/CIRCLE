import type { ShellTheme } from './shellTheme';
import { getStudioPreviewOverlay, isStudioPreview } from './studioPreviewRuntime';

/**
 * Chat bubble layout + fallback palette (colors come from shellTheme via chatBubbleFromTheme).
 */
export const CHAT_BUBBLE = {
  maxWidthRatio: 0.72,
  maxWidthCap: 480,
  minGutter: 12,
  padH: 8,
  padV: 6,
  radius: 15,
  incomingBg: '#ffffff',
  incomingBorder: 'transparent',
  outgoingBg: '#d4edfa',
  outgoingBorder: 'transparent',
  text: '#0f172a',
  textIncoming: '#0f172a',
  textOutgoing: '#0f172a',
  metaIncoming: '#94a3b8',
  metaOutgoing: '#0369a1',
  mentionLinkIncoming: '#2563eb',
  mentionLinkOutgoing: '#0369a1',
  mediaCapH: 320,
} as const;

export type ChatBubbleTokens = typeof CHAT_BUBBLE;

/**
 * Opaque chat bubble fills for callers that only have a light/dark mode (no full ShellTheme).
 */
export const CHAT_BUBBLE_OPAQUE = {
  light: {
    incomingBg: CHAT_BUBBLE.incomingBg,
    outgoingBg: CHAT_BUBBLE.outgoingBg,
    incomingText: CHAT_BUBBLE.textIncoming,
    outgoingText: CHAT_BUBBLE.textOutgoing,
    metaIn: CHAT_BUBBLE.metaIncoming,
    metaOut: CHAT_BUBBLE.metaOutgoing,
    incomingBorder: CHAT_BUBBLE.incomingBorder,
    outgoingBorder: CHAT_BUBBLE.outgoingBorder,
  },
  dark: {
    incomingBg: '#1a2332',
    outgoingBg: '#2a6289',
    incomingText: '#f8fafc',
    outgoingText: '#f8fafc',
    metaIn: '#94969e',
    metaOut: '#93d4f5',
    incomingBorder: 'transparent',
    outgoingBorder: 'transparent',
  },
} as const;

export type OpaqueBubblePalette = (typeof CHAT_BUBBLE_OPAQUE)['light'] & {
  incomingBorder?: string;
  outgoingBorder?: string;
};

export function opaqueBubblePalette(mode: 'light' | 'dark'): OpaqueBubblePalette {
  return CHAT_BUBBLE_OPAQUE[mode];
}

/** App chat bubbles — shell theme is the single source of truth for colors. */
export function chatBubbleFromTheme(theme: ShellTheme): ChatBubbleTokens {
  let incomingBg = theme.chatIncomingBg;
  let outgoingBg = theme.chatOutgoingBg;
  let radius = CHAT_BUBBLE.radius;

  if (isStudioPreview()) {
    const chatBubble = getStudioPreviewOverlay()?.components?.['chats/ChatBubble'];
    const styles = chatBubble?.styles;
    if (typeof styles?.incomingBg === 'string' && styles.incomingBg) incomingBg = styles.incomingBg;
    else if (typeof styles?.background === 'string' && styles.background) incomingBg = styles.background;
    if (typeof styles?.outgoingBg === 'string' && styles.outgoingBg) outgoingBg = styles.outgoingBg;
    else if (typeof styles?.background === 'string' && styles.background && !styles?.outgoingBg) {
      outgoingBg = styles.background;
    }
    if (styles?.borderRadius != null) {
      const n = Number(styles.borderRadius);
      if (!Number.isNaN(n)) radius = n;
    }
  }

  return {
    ...CHAT_BUBBLE,
    radius,
    incomingBg,
    incomingBorder: theme.chatIncomingBorder,
    outgoingBg,
    outgoingBorder: theme.chatOutgoingBorder,
    text: theme.chatBubbleText,
    textIncoming: theme.chatBubbleText,
    textOutgoing: theme.chatBubbleTextOutgoing,
    metaIncoming: theme.chatMetaIncoming,
    metaOutgoing: theme.chatMetaOutgoing,
    mentionLinkIncoming: theme.chatMentionIncoming,
    mentionLinkOutgoing: theme.chatMentionOutgoing,
  };
}

export function bubbleMaxLayoutWidth(windowWidth: number): number {
  const ratio = windowWidth <= 320 ? 0.9 : CHAT_BUBBLE.maxWidthRatio;
  const byRatio = Math.floor(windowWidth * ratio);
  return Math.min(CHAT_BUBBLE.maxWidthCap, Math.max(220, byRatio), windowWidth - CHAT_BUBBLE.minGutter);
}

export function isOutgoingChatMessage(
  item: { kind?: string; senderId?: string },
  me: string | null
): boolean {
  if (!me) return false;
  const kind = item.kind ?? 'text';
  if (
    kind === 'image_pending' ||
    kind === 'video_pending' ||
    kind === 'voice_pending'
  ) {
    return true;
  }
  if (typeof item.senderId === 'string' && item.senderId.length > 0) {
    return item.senderId === me;
  }
  return false;
}

export function formatBubbleTime(d: Date): string {
  const h24 = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  const suf = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${m} ${suf}`;
}

/** Compact single-line time for under-sticker captions (avoids wrapping). */
export function formatStickerCaptionTime(d: Date): string {
  const h24 = d.getHours();
  const m = d.getMinutes().toString().padStart(2, '0');
  const suf = h24 >= 12 ? 'PM' : 'AM';
  const h12 = h24 % 12 || 12;
  return `${h12}:${m}\u202f${suf}`;
}
