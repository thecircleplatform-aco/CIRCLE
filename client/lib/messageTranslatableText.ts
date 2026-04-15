import type { ChatListMessage } from './circleMessagesApi';

/** Copy-friendly plain text (includes tombstone and media labels). */
export function clipboardTextForCopy(m: ChatListMessage): string | null {
  if (m.kind === 'deleted') {
    const t = m.text?.trim();
    return t && t.length > 0 ? t : 'This message was deleted';
  }
  return messagePlainTextForTranslate(m);
}

/** Plain string sent to `/api/translate` (media → short description). */
export function messagePlainTextForTranslate(m: ChatListMessage): string | null {
  if (m.kind === 'deleted') return null;
  if (m.kind === 'text' || m.kind === undefined) {
    const t = 'text' in m && typeof m.text === 'string' ? m.text.trim() : '';
    return t.length > 0 ? t : null;
  }
  if (m.kind === 'image' || m.kind === 'image_pending') return 'Photo';
  if (m.kind === 'video' || m.kind === 'video_pending') return 'Video';
  if (m.kind === 'voice' || m.kind === 'voice_pending') {
    const t =
      'voiceTranscript' in m && typeof m.voiceTranscript === 'string'
        ? m.voiceTranscript.trim()
        : '';
    return t.length > 0 ? t : 'Voice message';
  }
  return null;
}
