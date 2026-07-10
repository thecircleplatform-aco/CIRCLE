import type { ChatListMessage } from './circleMessagesApi';
import { mediaCaptionText } from './mediaMessageCaption';

function isStickerishImage(m: ChatListMessage): boolean {
  if (m.kind === 'image' && 'sticker' in m && m.sticker === true) return true;
  if (m.kind === 'image_pending' && 'sticker' in m && m.sticker === true) return true;
  return false;
}

/** Copy-friendly plain text (includes tombstone and media labels). */
export function clipboardTextForCopy(m: ChatListMessage): string | null {
  if (m.kind === 'deleted') {
    const t = m.text?.trim();
    return t && t.length > 0 ? t : 'This message was deleted';
  }
  if (m.kind === 'image' || m.kind === 'image_pending') {
    const caption = mediaCaptionText(m);
    if (caption) return caption;
    return isStickerishImage(m) ? 'Sticker' : 'Photo';
  }
  if (m.kind === 'video' || m.kind === 'video_pending') {
    const caption = mediaCaptionText(m);
    return caption || 'Video';
  }
  return messagePlainTextForTranslate(m);
}

/** Plain string sent to `/api/translate` (text / voice transcript only — not media placeholders). */
export function messagePlainTextForTranslate(m: ChatListMessage): string | null {
  if (m.kind === 'deleted') return null;
  if (m.kind === 'text' || m.kind === undefined) {
    const t = 'text' in m && typeof m.text === 'string' ? m.text.trim() : '';
    return t.length > 0 ? t : null;
  }
  if (m.kind === 'image' || m.kind === 'image_pending') {
    return mediaCaptionText(m);
  }
  if (m.kind === 'video' || m.kind === 'video_pending') {
    const caption = mediaCaptionText(m);
    if (caption) return caption;
    const meta = 'voiceTranscriptMeta' in m ? m.voiceTranscriptMeta : undefined;
    const t =
      meta?.enhancedTranscript?.trim() ||
      meta?.originalTranscript?.trim() ||
      ('voiceTranscript' in m && typeof m.voiceTranscript === 'string'
        ? m.voiceTranscript.trim()
        : '');
    return t.length > 0 ? t : null;
  }
  if (m.kind === 'voice' || m.kind === 'voice_pending') {
    const meta = 'voiceTranscriptMeta' in m ? m.voiceTranscriptMeta : undefined;
    const t =
      meta?.enhancedTranscript?.trim() ||
      meta?.originalTranscript?.trim() ||
      ('voiceTranscript' in m && typeof m.voiceTranscript === 'string'
        ? m.voiceTranscript.trim()
        : '');
    return t.length > 0 ? t : 'Voice message';
  }
  return null;
}
