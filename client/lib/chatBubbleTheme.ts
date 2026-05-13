/**
 * Chat bubble look: Telegram-like proportions; outgoing uses a light brand-blue tint.
 */
export const CHAT_BUBBLE = {
  /** Wider bubbles on phone; still leaves a thin edge for scroll and bubble tails. */
  maxWidthRatio: 0.92,
  maxWidthCap: 560,
  /** Minimum space left for `maxWidth` vs full window (both sides combined in practice). */
  minGutter: 16,
  /** Mobile-first premium spacing */
  padH: 12,
  padV: 8,
  radius: 18,
  incomingBg: '#FFFFFF',
  incomingBorder: 'rgba(148, 163, 184, 0.28)',
  /** Light brand-blue outgoing bubble */
  outgoingBg: '#DFF4FF',
  outgoingBorder: 'rgba(29, 161, 242, 0.2)',
  /** Default / incoming body text */
  text: '#0F172A',
  textIncoming: '#0F172A',
  textOutgoing: '#000000',
  metaIncoming: '#94A3B8',
  metaOutgoing: '#1F7FAA',
  /** Inline @mentions inside message body (link-like) */
  mentionLinkIncoming: '#2563EB',
  mentionLinkOutgoing: '#0369A1',
  /** Read receipts on outgoing voice/meta — same family as `metaOutgoing`, not accent cyan */
  readTickBlue: '#1F7FAA',
  /** Media cap height before subtracting vertical padding */
  mediaCapH: 320,
} as const;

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
