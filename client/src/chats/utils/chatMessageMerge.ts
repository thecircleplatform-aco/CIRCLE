import { coerceDeletedTombstone, type ChatListMessage, type ServerMessage } from '@/lib/circleMessagesApi';
import { chatMessageAuthorLabel, isOutgoingChatMessage } from '@/lib/chatBubbleTheme';
import type { ChatMode } from '@/lib/chatRoute';
import type {
  PendingImageMessage,
  PendingVideoMessage,
  PendingVoiceMessage,
} from '@/lib/circleMessagesApi';

/** Sender can recall (undo) their own delete within this window. */
export const RECALL_WINDOW_MS = 5 * 60 * 1000;

/** Instant delete UI — recall card appears before the API responds. */
export function buildOptimisticDeleteTombstone(
  target: ChatListMessage,
  senderId: string,
  messageId: string
): ServerMessage {
  const deletedAt = Date.now();
  const recallText =
    (target.kind === 'text' || target.kind == null) &&
    typeof target.text === 'string' &&
    target.text.trim()
      ? target.text.trim()
      : undefined;
  return coerceDeletedTombstone({
    id: messageId,
    sentAt: target.sentAt,
    senderId: target.senderId ?? senderId,
    kind: 'deleted',
    text: 'This message was deleted',
    deletedForEveryone: true,
    deletedAt,
    canRecall: true,
    recallableUntil: deletedAt + RECALL_WINDOW_MS,
    ...(recallText ? { recallText } : {}),
    ...(target.clientUploadId ? { clientUploadId: target.clientUploadId } : {}),
    ...('senderDisplayName' in target && target.senderDisplayName
      ? { senderDisplayName: target.senderDisplayName }
      : {}),
  });
}

/** Instant recall — rebuild text message from tombstone snapshot (client-side). */
export function optimisticRestoredFromTombstone(tombstone: ChatListMessage): ServerMessage | null {
  if (tombstone.kind !== 'deleted') return null;
  const recallText =
    typeof (tombstone as { recallText?: string }).recallText === 'string'
      ? (tombstone as { recallText: string }).recallText.trim()
      : '';
  if (!recallText) return null;
  return {
    id: tombstone.id,
    sentAt: tombstone.sentAt,
    senderId: tombstone.senderId,
    kind: 'text',
    text: recallText,
    ...(tombstone.clientUploadId ? { clientUploadId: tombstone.clientUploadId } : {}),
    ...('senderDisplayName' in tombstone && tombstone.senderDisplayName
      ? { senderDisplayName: tombstone.senderDisplayName }
      : {}),
  };
}

/** Merge POST /messages response: user message, optional agent reply, optional ghost moderation. */
export function mergeOutboundPostResponse(
  prev: ChatListMessage[],
  msg: ServerMessage,
  opts?: { dropOptimisticId?: string }
): ChatListMessage[] {
  let next = mergeServerMessage(prev, msg, opts);
  const ghostMod = (msg as ServerMessage & { ghostModerationReply?: ServerMessage }).ghostModerationReply;
  if (ghostMod) {
    next = mergeServerMessage(next, ghostMod);
  }
  const agentReply = (msg as ServerMessage & { agentReply?: ServerMessage }).agentReply;
  if (agentReply) {
    next = mergeServerMessage(next, agentReply);
  }
  return next;
}

export function mergeServerMessage(
  prev: ChatListMessage[],
  msg: ServerMessage,
  opts?: { dropOptimisticId?: string }
): ChatListMessage[] {
  const msgNorm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
  let base = prev;
  const dropId = opts?.dropOptimisticId?.trim();
  if (dropId) {
    base = base.filter((m) => m.id !== dropId);
  }
  if (msgNorm.clientUploadId) {
    const cuid = msgNorm.clientUploadId;
    base = base.filter((m) => {
      if (m.clientUploadId !== cuid) return true;
      if (msgNorm.kind === 'deleted') return false;
      if (
        m.kind === 'image_pending' ||
        m.kind === 'video_pending' ||
        m.kind === 'voice_pending'
      ) {
        return false;
      }
      if ((m.kind === 'text' || m.kind == null) && (m.status === 'sending' || m.status === 'sent')) return false;
      return true;
    });
  }
  const existingIdx = base.findIndex((m) => m.id === msgNorm.id);
  if (existingIdx >= 0) {
    const existing = base[existingIdx]!;
    /** Edits/recalls must never change timeline position — keep original sentAt. */
    const preserved = {
      ...msgNorm,
      sentAt: existing.sentAt,
    };
    return base.map((m, i) => (i === existingIdx ? preserved : m));
  }
  /** Fallback: match by clientUploadId when id changed (optimistic → server). */
  if (msgNorm.clientUploadId) {
    const cuid = msgNorm.clientUploadId;
    const uploadIdx = base.findIndex(
      (m) =>
        m.clientUploadId === cuid &&
        (m.id === msgNorm.id || isOptimisticTextMessageId(m.id) || m.kind === 'deleted')
    );
    if (uploadIdx >= 0) {
      const existing = base[uploadIdx]!;
      const preserved = {
        ...msgNorm,
        sentAt: existing.sentAt,
      };
      return base.map((m, i) => (i === uploadIdx ? preserved : m));
    }
  }
  return [...base, msgNorm];
}

/** Update a row in-place without re-sorting or appending — for recall/edit updates. */
export function replaceMessageAtId(
  prev: ChatListMessage[],
  msg: ServerMessage
): ChatListMessage[] {
  const msgNorm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
  const idx = prev.findIndex((m) => m.id === msgNorm.id);
  if (idx < 0) return mergeServerMessage(prev, msgNorm);
  const preserved = { ...msgNorm, sentAt: prev[idx]!.sentAt };
  const next = prev.slice();
  next[idx] = preserved as ChatListMessage;
  return next;
}

export function mergeFetchedSnapshotIntoMessages(
  prev: ChatListMessage[],
  latest: ServerMessage[]
): ChatListMessage[] {
  let next = prev;
  for (const msg of latest) {
    const norm = msg.kind === 'deleted' ? coerceDeletedTombstone(msg) : msg;
    next = mergeServerMessage(next, norm);
  }
  return [...next].sort((a, b) => {
    const ta = Number(a.sentAt) - Number(b.sentAt);
    if (ta !== 0) return ta;
    return String(a.id).localeCompare(String(b.id));
  });
}

const TWENTY_FOUR_H_MS = 24 * 60 * 60 * 1000;

export function isPendingChatMessage(
  m: ChatListMessage
): m is PendingImageMessage | PendingVideoMessage | PendingVoiceMessage {
  return (
    m.kind === 'image_pending' ||
    m.kind === 'video_pending' ||
    m.kind === 'voice_pending'
  );
}

export function messageSupportsLocalReaction(m: ChatListMessage): boolean {
  if (isPendingChatMessage(m)) return false;
  if (m.kind === 'deleted') return false;
  return true;
}

export function isOptimisticTextMessageId(id: string): boolean {
  return id.startsWith('pending-text-');
}

/** Map an optimistic text row to the server-confirmed message id when available. */
export function resolveMessageIdForServerAction(
  messages: ChatListMessage[],
  message: ChatListMessage
): string | null {
  if (!isOptimisticTextMessageId(message.id)) return message.id;
  const cuid = typeof message.clientUploadId === 'string' ? message.clientUploadId.trim() : '';
  if (!cuid) return null;
  const confirmed = messages.find(
    (m) =>
      m.clientUploadId === cuid &&
      !isOptimisticTextMessageId(m.id) &&
      m.kind !== 'deleted'
  );
  return confirmed?.id ?? null;
}

export function canDeleteForEveryone(m: ChatListMessage, me: string | null): boolean {
  if (!me || isPendingChatMessage(m)) return false;
  if (m.kind === 'deleted') return false;
  const senderId = m.senderId;
  if (typeof senderId !== 'string' || senderId !== me) return false;
  return Date.now() - m.sentAt <= TWENTY_FOUR_H_MS;
}

/** Circle admin / group creator removing someone else's message for all members. */
export function canModerateDeleteForEveryone(
  m: ChatListMessage,
  me: string | null,
  canModerateChat: boolean
): boolean {
  if (!me || !canModerateChat || isPendingChatMessage(m) || m.kind === 'deleted') return false;
  const senderId = typeof m.senderId === 'string' ? m.senderId.trim() : '';
  if (!senderId || senderId === me.trim()) return false;
  return true;
}

export function canShowMessageDeleteMenu(m: ChatListMessage | null, me: string | null): boolean {
  if (!m || !me || isPendingChatMessage(m) || m.kind === 'deleted') return false;
  return true;
}

export type OutgoingReceiptStatus = 'sending' | 'failed' | 'sent' | 'read';

/** Telegram-style tick state for outgoing messages (DM, group, circle). */
export function outgoingReceiptStatus(
  item: ChatListMessage,
  me: string | null,
  chatMode: ChatMode,
  peerLastReadAt: number | null
): OutgoingReceiptStatus | null {
  if (!me || !isOutgoingChatMessage(item, me)) return null;

  if (isPendingChatMessage(item)) {
    return item.uploadStatus === 'failed' ? 'failed' : 'sending';
  }
  const st = (item as { status?: string }).status;
  if (st === 'failed') return 'failed';
  // Text sends show a single tick immediately; only media uploads keep the clock.
  if (st === 'sending' && isPendingChatMessage(item)) return 'sending';

  if (chatMode === 'dm' && peerLastReadAt != null && item.sentAt <= peerLastReadAt) {
    return 'read';
  }
  return 'sent';
}

/** @deprecated Use outgoingReceiptStatus + MessageReceiptTicks */
export function dmReceiptColorForOutgoing(
  item: ChatListMessage,
  me: string | null,
  chatMode: ChatMode,
  peerLastReadAt: number | null
): string | null {
  const status = outgoingReceiptStatus(item, me, chatMode, peerLastReadAt);
  if (!status) return null;
  switch (status) {
    case 'failed':
    case 'sending':
      return '#ef4444';
    case 'read':
      return '#22c55e';
    case 'sent':
      return '#3b82f6';
  }
}

export function isServerMessage(msg: unknown): msg is ServerMessage {
  if (!msg || typeof msg !== 'object') return false;
  const m = msg as Record<string, unknown>;
  return typeof m.id === 'string' && typeof m.sentAt === 'number';
}

export type ImageViewerOpen = {
  imageUrl: string;
  thumbnailUrl?: string;
  messageId: string;
  senderName: string;
  createdAt: number;
  isSticker?: boolean;
  galleryUrls?: string[];
  initialSlideIndex?: number;
};

export function buildImageViewerState(
  item: Extract<ChatListMessage, { kind: 'image' }>,
  viewerUserId: string | null,
  slideIndex?: number
): ImageViewerOpen {
  const album =
    Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2 ? item.mediaUrls : null;
  const urls = album ?? [item.mediaUrl];
  const idx = Math.min(Math.max(0, slideIndex ?? 0), urls.length - 1);
  const base: ImageViewerOpen = {
    imageUrl: urls[idx]!,
    thumbnailUrl: idx === 0 ? item.thumbnailUrl : undefined,
    messageId: item.id,
    senderName: chatMessageAuthorLabel(item, viewerUserId),
    createdAt: item.sentAt,
    isSticker: item.sticker === true,
  };
  if (album) {
    base.galleryUrls = album;
    base.initialSlideIndex = idx + 1;
  }
  return base;
}

export function stickerPrimaryUrlFromImageMessage(
  item: Extract<ChatListMessage, { kind: 'image' } | { kind: 'image_pending' }>,
  slide?: number
): string {
  if (item.kind === 'image_pending') return item.localPreviewUri;
  const album = Array.isArray(item.mediaUrls) && item.mediaUrls.length >= 2 ? item.mediaUrls : null;
  const urls = album ?? [item.mediaUrl];
  const i = Math.min(Math.max(0, slide ?? 0), urls.length - 1);
  return urls[i] ?? item.mediaUrl;
}

export function parseGhostPollCommand(raw: string): { question: string; options: string[] } | null {
  const t = String(raw || '').trim();
  const m = t.match(/^\/(?:ghost|ghist)\s+poll\s+(.+)$/i);
  if (!m) return null;
  const parts = m[1]
    .split('|')
    .map((s) => s.trim())
    .filter(Boolean);
  if (parts.length < 3) return null;
  const [question, ...opts] = parts;
  return {
    question: question.slice(0, 220),
    options: opts.slice(0, 6).map((o) => o.slice(0, 90)),
  };
}

export function formatMemberCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1000) return `${(n / 1000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}
