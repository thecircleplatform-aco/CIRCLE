import type { ShellTheme } from './shellTheme';

/**
 * Chat bubble look: Telegram-like proportions; outgoing uses a light brand-blue tint.
 * Prefer `chatBubbleFromTheme(theme)` in UI; static `CHAT_BUBBLE` remains for legacy call sites.
 */
export const CHAT_BUBBLE = {
  /** Cap width so short messages hug text; long messages still wrap comfortably. */
  maxWidthRatio: 0.78,
  maxWidthCap: 560,
  /** Minimum space left for `maxWidth` vs full window (both sides combined in practice). */
  minGutter: 16,
  /** Mobile-first premium spacing */
  padH: 14,
  padV: 9,
  radius: 23,
  incomingBg: '#FAFBFC',
  incomingBorder: 'transparent',
  /** Vivid Circle blue — readable on soft wallpaper gradient */
  outgoingBg: '#94D6F5',
  outgoingBorder: 'rgba(34, 158, 217, 0.34)',
  /** Default / incoming body text */
  text: '#0F172A',
  textIncoming: '#0F172A',
  textOutgoing: '#0F172A',
  metaIncoming: '#94A3B8',
  metaOutgoing: '#0369A1',
  /** Inline @mentions inside message body (link-like) */
  mentionLinkIncoming: '#2563EB',
  mentionLinkOutgoing: '#0369A1',
  /** Read receipts on outgoing voice/meta — same family as `metaOutgoing`, not accent cyan */
  readTickBlue: '#0284C7',
  /** Media cap height before subtracting vertical padding */
  mediaCapH: 320,
} as const;

export type ChatBubbleTokens = typeof CHAT_BUBBLE;

/**
 * 100% opaque chat bubble fills (thread + main chat). Never use translucent rgba here.
 */
export const CHAT_BUBBLE_OPAQUE = {
  light: {
    incomingBg: '#FAFBFC',
    outgoingBg: '#94D6F5',
    incomingText: '#0F172A',
    outgoingText: '#0F172A',
    metaIn: '#94A3B8',
    metaOut: '#0369A1',
  },
  dark: {
    incomingBg: '#1A2332',
    outgoingBg: '#2A6289',
    incomingText: '#F8FAFC',
    outgoingText: '#F8FAFC',
    metaIn: '#94A3B8',
    metaOut: '#93D4F5',
  },
} as const;

export type OpaqueBubblePalette = (typeof CHAT_BUBBLE_OPAQUE)['light'];

export function opaqueBubblePalette(mode: 'light' | 'dark'): OpaqueBubblePalette {
  return CHAT_BUBBLE_OPAQUE[mode];
}

/** Default app chat bubbles — same opaque palette as thread replies. */
export function chatBubbleFromTheme(theme: ShellTheme): ChatBubbleTokens {
  const palette = opaqueBubblePalette(theme.mode === 'dark' ? 'dark' : 'light');
  return {
    ...CHAT_BUBBLE,
    incomingBg: palette.incomingBg,
    incomingBorder: 'transparent',
    outgoingBg: palette.outgoingBg,
    outgoingBorder: theme.mode === 'light' ? 'rgba(34, 158, 217, 0.34)' : 'transparent',
    text: palette.incomingText,
    textIncoming: palette.incomingText,
    textOutgoing: palette.outgoingText,
    metaIncoming: palette.metaIn,
    metaOutgoing: palette.metaOut,
    mentionLinkIncoming: theme.chatMentionIncoming,
    mentionLinkOutgoing: theme.chatMentionOutgoing,
    readTickBlue: palette.metaOut,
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
  const suf = h24 >= 12 ? 'pm' : 'am';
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
