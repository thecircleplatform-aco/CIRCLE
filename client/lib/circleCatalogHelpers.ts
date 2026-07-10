import type { ChatMode } from './chatRoute';
import type { ChatListMessage } from './circleMessagesApi';
import { buildReplyTargetFromMessage, chatMessageAuthorLabel } from './replyPreviewFromMessage';

export function chatModeToSourceMode(mode: ChatMode): string {
  if (mode === 'dm') return 'dm';
  if (mode === 'group') return 'group';
  if (mode === 'privateCircle') return 'private_circle';
  return 'circle';
}

export function sourceModeToChatMode(sourceMode: string): ChatMode {
  const s = String(sourceMode || 'circle').toLowerCase();
  if (s === 'dm') return 'dm';
  if (s === 'group') return 'group';
  if (s === 'private_circle') return 'privateCircle';
  return 'circle';
}

export function messageSnippet(msg: ChatListMessage, userId: string | null): string {
  const reply = buildReplyTargetFromMessage(msg, userId ?? '');
  return reply.previewText || 'Message';
}

export function messageSenderLabel(msg: ChatListMessage, userId: string | null): string {
  return chatMessageAuthorLabel(msg, userId);
}

export const MINI_CIRCLE_KIND_LABELS: Record<string, string> = {
  save_messages: 'Save Messages',
  pinned_messages: 'Pinned Messages',
  rivenn_ai: 'Rivenn AI',
  ghost_security: 'Ghost Security',
  ai_support: 'AI Support 24/7',
  translator: 'Translator',
  web_console: 'Web Console',
  family: 'Family',
  class_study: 'Class / Study',
  circle_notes: 'Circle Notes',
  smart_reminders: 'Smart Reminders',
};
