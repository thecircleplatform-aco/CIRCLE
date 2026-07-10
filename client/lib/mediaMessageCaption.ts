import type { ChatListMessage } from './circleMessagesApi';

/** Caption text for image/video bubbles (not stickers). */
export function mediaCaptionText(m: ChatListMessage): string | null {
  if (
    m.kind !== 'image' &&
    m.kind !== 'video' &&
    m.kind !== 'image_pending' &&
    m.kind !== 'video_pending'
  ) {
    return null;
  }
  if ('sticker' in m && m.sticker === true) return null;
  const t = 'text' in m && typeof m.text === 'string' ? m.text.trim() : '';
  return t.length > 0 ? t : null;
}
