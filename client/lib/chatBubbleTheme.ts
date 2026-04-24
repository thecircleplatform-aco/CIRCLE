/**
 * Chat bubble look: Telegram-like proportions; outgoing uses a light brand-blue tint.
 */
export const CHAT_BUBBLE = {
  maxWidthRatio: 0.78,
  maxWidthCap: 320,
  minGutter: 24,
  /** Tight inner padding (Telegram-ish) */
  padH: 7,
  padV: 6,
  radius: 12,
  incomingBg: '#FFFFFF',
  incomingBorder: '#E7E7E7',
  /** Light brand-blue outgoing bubble */
  outgoingBg: '#D9F1FB',
  outgoingBorder: 'rgba(34, 158, 217, 0.32)',
  /** Default / incoming body text */
  text: '#0F172A',
  textIncoming: '#0F172A',
  textOutgoing: '#000000',
  metaIncoming: '#94A3B8',
  metaOutgoing: '#1F7FAA',
  /** Inline @mentions inside message body (link-like) */
  mentionLinkIncoming: '#2563EB',
  mentionLinkOutgoing: '#0369A1',
  /** Read / outgoing status ticks (accent cyan) */
  readTickBlue: '#22D3EE',
  /** Media cap height before subtracting vertical padding */
  mediaCapH: 300,
} as const;

export function bubbleMaxLayoutWidth(windowWidth: number): number {
  const byRatio = Math.floor(windowWidth * CHAT_BUBBLE.maxWidthRatio);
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
