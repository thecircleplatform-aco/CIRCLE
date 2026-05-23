import { parseAgentChartPayload } from './agentMessagePayload';
import type { ChatListMessage } from './circleMessagesApi';

/**
 * Lowercased haystack of visible / copyable text for matching the in-chat search query.
 * Includes translations, reply snippets, transcripts, poll copy, and agent chart text.
 */
export function chatMessageSearchHaystack(
  m: ChatListMessage,
  translationText?: string | null
): string {
  const chunks: string[] = [];
  const add = (v: unknown) => {
    if (typeof v !== 'string') return;
    const t = v.trim();
    if (t) chunks.push(t);
  };

  if (translationText) add(translationText);

  const replyTo = 'replyTo' in m ? m.replyTo : undefined;
  if (replyTo && typeof replyTo.previewText === 'string') {
    add(replyTo.previewText);
  }

  if (m.kind === 'deleted') {
    add(m.text);
    add('This message was deleted');
    return chunks.join('\n').toLowerCase();
  }

  if (m.kind === 'poll' && 'poll' in m) {
    add(m.poll.question);
    for (const o of m.poll.options) add(o.text);
    if (m.poll.isClosed) add('Poll closed');
    return chunks.join('\n').toLowerCase();
  }

  if (m.kind === 'voice' || m.kind === 'voice_pending') {
    add('voiceTranscript' in m ? m.voiceTranscript : '');
    const meta = 'voiceTranscriptMeta' in m ? m.voiceTranscriptMeta : undefined;
    if (meta) {
      add(meta.originalTranscript);
      add(meta.enhancedTranscript);
      add(meta.summary);
      for (const p of meta.keyPoints || []) add(p);
      for (const t of Object.values(meta.translations || {})) add(t);
    }
    add('Voice message');
    return chunks.join('\n').toLowerCase();
  }

  if (m.kind === 'image' || m.kind === 'image_pending') {
    add('sticker' in m && m.sticker ? 'Sticker' : 'Photo');
    return chunks.join('\n').toLowerCase();
  }

  if (m.kind === 'video' || m.kind === 'video_pending') {
    add('voiceTranscript' in m ? m.voiceTranscript : '');
    const meta = 'voiceTranscriptMeta' in m ? m.voiceTranscriptMeta : undefined;
    if (meta) {
      add(meta.originalTranscript);
      add(meta.enhancedTranscript);
      add(meta.summary);
      for (const p of meta.keyPoints || []) add(p);
      for (const t of Object.values(meta.translations || {})) add(t);
    }
    add('Video');
    return chunks.join('\n').toLowerCase();
  }

  if (m.kind === 'text' || m.kind == null) {
    add(typeof m.text === 'string' ? m.text : '');
    const { plainText, chart } = parseAgentChartPayload(String(m.text || ''));
    add(plainText);
    if (chart) {
      add(chart.title);
      for (const lab of chart.labels) add(lab);
    }
  }

  return chunks.join('\n').toLowerCase();
}
