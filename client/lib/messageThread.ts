import { ghostGuidePlainLine, parseAgentChartPayload } from './agentMessagePayload';
import { deletedMessageTombstoneText } from './ghostModerationUi';
import type { ChatListMessage } from './circleMessagesApi';
import { chatMessageAuthorLabel } from './replyPreviewFromMessage';
import { sanitizePublicMediaUrl } from './sanitizeMediaUrl';

const THREAD_OPEN_MENTION_RE = /(?:^|\s)@thread(?=\s|$)/gi;

/** Strip `@thread` from composer text; when present the client opens the thread after send. */
export function extractThreadOpenFlag(raw: string): { cleanText: string; wantsThread: boolean } {
  const text = String(raw || '');
  if (!/(?:^|\s)@thread(?=\s|$)/i.test(text)) {
    return { cleanText: text.trim(), wantsThread: false };
  }
  const cleanText = text
    .replace(THREAD_OPEN_MENTION_RE, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { cleanText, wantsThread: true };
}

/** True when message belongs to a comment thread (not the circle main timeline). */
export function isThreadChildMessage(msg: ChatListMessage): boolean {
  const m = msg as { threadParentMessageId?: string };
  return typeof m.threadParentMessageId === 'string' && m.threadParentMessageId.trim().length > 0;
}

/** Main circle chat list — excludes Eddie/Ghost thread replies. */
export function filterMainChatTimeline(messages: readonly ChatListMessage[]): ChatListMessage[] {
  return messages.filter((m) => !isThreadChildMessage(m));
}

/** Thread-only replies keyed by parent id (ignores main-chat swipe-quote `replyTo`). */
export function countThreadRepliesByParent(messages: readonly ChatListMessage[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const m of messages) {
    if (!isThreadChildMessage(m)) continue;
    const parentId = (m as { threadParentMessageId?: string }).threadParentMessageId?.trim();
    if (!parentId) continue;
    counts[parentId] = (counts[parentId] ?? 0) + 1;
  }
  return counts;
}

export function threadReplyCount(
  counts: Record<string, number>,
  messageId: string
): number {
  return counts[messageId] ?? 0;
}

function truncate(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (!t) return '';
  return t.length <= max ? t : `${t.slice(0, max - 1)}…`;
}

/** Short preview for the thread header card. */
export function messageThreadPreview(msg: ChatListMessage, currentUserId: string | null): string {
  if (msg.kind === 'deleted') {
    return deletedMessageTombstoneText(msg, null);
  }
  if (msg.kind === 'voice' || msg.kind === 'voice_pending') {
    return 'Voice message';
  }
  if (msg.kind === 'video' || msg.kind === 'video_pending') {
    return 'Video';
  }
  if (msg.kind === 'image' || msg.kind === 'image_pending') {
    return 'Photo';
  }
  if (msg.kind === 'poll') {
    return msg.poll?.question?.trim() || 'Poll';
  }
  if (msg.kind === 'text' || msg.kind == null) {
    const raw = msg.text || '';
    const ghostLine = ghostGuidePlainLine(raw);
    if (ghostLine) return truncate(ghostLine, 120);
    const chart = parseAgentChartPayload(raw);
    const body =
      typeof chart.plainText === 'string' && chart.plainText.trim()
        ? chart.plainText
        : raw;
    return truncate(body, 120) || 'Message';
  }
  return 'Message';
}

export function messageThreadAuthor(msg: ChatListMessage, currentUserId: string | null): string {
  return chatMessageAuthorLabel(msg, currentUserId);
}

export type ThreadCommenter = {
  id: string;
  avatarUrl?: string | null;
  initials: string;
};

/** Recent unique commenters for the Telegram-style avatar stack. */
export function threadCommentersForParent(
  messages: readonly ChatListMessage[],
  parentId: string,
  max = 4
): ThreadCommenter[] {
  const replies = messages
    .filter((m) => {
      if (!isThreadChildMessage(m)) return false;
      const pid = (m as { threadParentMessageId?: string }).threadParentMessageId?.trim();
      return pid === parentId;
    })
    .sort((a, b) => b.sentAt - a.sentAt);
  const seen = new Set<string>();
  const out: ThreadCommenter[] = [];
  for (const m of replies) {
    const sid =
      'senderId' in m && typeof m.senderId === 'string' && m.senderId.trim()
        ? m.senderId.trim()
        : m.id;
    if (seen.has(sid)) continue;
    seen.add(sid);
    const rawAvatar =
      'senderAvatarUrl' in m &&
      typeof (m as { senderAvatarUrl?: string }).senderAvatarUrl === 'string'
        ? (m as { senderAvatarUrl?: string }).senderAvatarUrl
        : null;
    const avatarUrl = rawAvatar ? sanitizePublicMediaUrl(rawAvatar) : null;
    const name = chatMessageAuthorLabel(m, null);
    out.push({
      id: sid,
      avatarUrl,
      initials: (name.trim().charAt(0) || '?').toUpperCase(),
    });
    if (out.length >= max) break;
  }
  return out;
}
