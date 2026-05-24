import { coerceDeletedTombstone, type ChatListMessage, type ServerMessage } from '@/lib/circleMessagesApi';
import { chatMessageAuthorLabel, isOutgoingChatMessage } from '@/lib/chatBubbleTheme';
import type { ChatMode } from '@/lib/chatRoute';
import type {
  PendingImageMessage,
  PendingVideoMessage,
  PendingVoiceMessage,
} from '@/lib/circleMessagesApi';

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
      if ((m.kind === 'text' || m.kind == null) && m.status === 'sending') return false;
      return true;
    });
  }
  const existingIdx = base.findIndex((m) => m.id === msgNorm.id);
  if (existingIdx >= 0) {
    return base.map((m, i) => (i === existingIdx ? msgNorm : m));
  }
  return [...base, msgNorm];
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

export function canDeleteForEveryone(m: ChatListMessage, me: string | null): boolean {
  if (!me || isPendingChatMessage(m)) return false;
  if (m.kind === 'deleted') return false;
  const senderId = m.senderId;
  if (typeof senderId !== 'string' || senderId !== me) return false;
  return Date.now() - m.sentAt <= TWENTY_FOUR_H_MS;
}

export function dmReceiptColorForOutgoing(
  item: ChatListMessage,
  me: string | null,
  chatMode: ChatMode,
  peerLastReadAt: number | null
): string | null {
  if (chatMode !== 'dm' || !me) return null;
  if (!isOutgoingChatMessage(item, me)) return null;
  if (peerLastReadAt == null) {
    return '#3b82f6';
  }
  if (isPendingChatMessage(item)) {
    if (item.uploadStatus === 'failed') return '#ef4444';
    return '#ef4444';
  }
  const st = (item as { status?: string }).status;
  if (st === 'sending') return '#ef4444';
  if (item.sentAt <= peerLastReadAt) return '#22c55e';
  return '#3b82f6';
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
