import { sessionHeaders } from './circleSession';
import type { MessageReplyTo } from './replyTypes';
import type { VoiceTranscriptMeta } from './voiceTranscriptionTypes';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { withCircleApiLocalFallback } from './circleApiFetch';

/** Avoid `Unexpected token '<'` when the server returns HTML (SPA index, 404 page, proxy misroute). */
export async function readCircleApiJson<T extends Record<string, unknown>>(
  res: Response,
  context: string
): Promise<T> {
  const text = await res.text();
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error(`${context}: empty response (HTTP ${res.status}).`);
  }
  if (trimmed.startsWith('<')) {
    throw new Error(
      `${context}: the server sent a web page instead of JSON (HTTP ${res.status}). ` +
        'Set EXPO_PUBLIC_CIRCLE_API_URL (or app config extra.circleApiBaseUrl) to your Circle API base URL ' +
        '(the Node server), not the static web app URL — and deploy a server build that includes the Rivenn coach route.'
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new Error(`${context}: response was not valid JSON (HTTP ${res.status}).`);
  }
}

export type ServerMessage =
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      /** Server: DM sharing / protection — hide copy of sensitive content. */
      noForward?: boolean;
      kind: 'poll';
      poll: {
        pollId: string;
        question: string;
        isClosed: boolean;
        totalVotes: number;
        myOptionId: string | null;
        options: Array<{
          optionId: string;
          text: string;
          votes: number;
        }>;
      };
      replyTo?: MessageReplyTo;
      /** Set when message is a thread reply — hidden from main circle timeline. */
      threadParentMessageId?: string;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind: 'deleted';
      text: string;
      deletedForEveryone?: true;
      /** When the delete happened (server clock). */
      deletedAt?: number;
      /** Sender-only: message can still be recalled until this timestamp. */
      canRecall?: boolean;
      recallableUntil?: number;
      /** Sender-only: original text snapshot for edit-after-recall prefill. */
      recallText?: string;
      /** Ghost Security removed this message for rule-breaking language. */
      ghostModerated?: true;
      adminModerated?: true;
      moderationWarning?: true;
      replyTo?: MessageReplyTo;
      /** Set when message is a thread reply — hidden from main circle timeline. */
      threadParentMessageId?: string;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind?: 'text';
      text: string;
      /** Set when the sender edited this message (pencil indicator). */
      editedAt?: number;
      /** Ghost Security: others see a placeholder until the requester reveals. */
      ghostContentHidden?: boolean;
      /** Only the member who ran /ghost can flip visibility for everyone. */
      ghostCanTogglePublic?: boolean;
      /** When true, full Ghost text is visible to all chat members. */
      ghostPublic?: boolean;
      /** Unique device-fingerprint views (Eddie / Ghost channel posts). */
      viewCount?: number;
      replyTo?: MessageReplyTo;
      /** Set when message is a thread reply — hidden from main circle timeline. */
      threadParentMessageId?: string;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind: 'voice';
      mimeType: string;
      durationMs: number;
      mediaUrl?: string;
      audioBase64?: string;
      voiceTranscript?: string;
      voiceTranscriptMeta?: VoiceTranscriptMeta;
      replyTo?: MessageReplyTo;
      /** Set when message is a thread reply — hidden from main circle timeline. */
      threadParentMessageId?: string;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind: 'image';
      mediaUrl: string;
      /** Optional caption shown below the image in the same bubble. */
      text?: string;
      /** Multi-image album (2+); first entry matches `mediaUrl`. */
      mediaUrls?: string[];
      thumbnailUrl?: string;
      width?: number;
      height?: number;
      mimeType?: string;
      /** Pack / face sticker: render small, no photo bubble chrome */
      sticker?: boolean;
      replyTo?: MessageReplyTo;
      /** Set when message is a thread reply — hidden from main circle timeline. */
      threadParentMessageId?: string;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind: 'video';
      mediaUrl: string;
      /** Optional caption shown below the video in the same bubble. */
      text?: string;
      mimeType: string;
      width?: number;
      height?: number;
      durationMs?: number;
      voiceTranscript?: string;
      voiceTranscriptMeta?: VoiceTranscriptMeta;
      replyTo?: MessageReplyTo;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind: 'location';
      latitude: number;
      longitude: number;
      label?: string;
      replyTo?: MessageReplyTo;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderBadgeLabel?: string;
      senderAvatarUrl?: string;
      senderKind?: 'member' | 'support' | 'system';
      supportAdminDisplayName?: string;
      status?: string;
      clientUploadId?: string;
      noForward?: boolean;
      kind: 'document';
      mediaUrl: string;
      fileName: string;
      mimeType: string;
      sizeBytes?: number;
      replyTo?: MessageReplyTo;
    };

/** Local-only row while image uploads; replaced when server message arrives */
export type PendingImageMessage = {
  id: string;
  sentAt: number;
  kind: 'image_pending';
  localPreviewUri: string;
  /** Caption typed in the composer while the upload is in flight. */
  text?: string;
  width?: number;
  height?: number;
  /** When set (e.g. face stickers), use sticker-sized bubble while optimistic */
  mimeType?: string;
  /** True for bundled face stickers */
  sticker?: boolean;
  clientUploadId: string;
  uploadStatus: 'uploading' | 'failed';
  /** Shown while uploading when user sent image as a reply */
  replyTo?: MessageReplyTo;
};

/** Local-only row while a video uploads */
export type PendingVideoMessage = {
  id: string;
  sentAt: number;
  kind: 'video_pending';
  localPreviewUri: string;
  /** Caption typed in the composer while the upload is in flight. */
  text?: string;
  width?: number;
  height?: number;
  durationMs?: number;
  clientUploadId: string;
  uploadStatus: 'uploading' | 'failed';
  replyTo?: MessageReplyTo;
};

/** Local-only row while a voice clip uploads */
export type PendingVoiceMessage = {
  id: string;
  sentAt: number;
  kind: 'voice_pending';
  mimeType: string;
  durationMs: number;
  /** file:// or blob: URL for local preview */
  playUri: string;
  voiceTranscript?: string;
  clientUploadId: string;
  uploadStatus: 'uploading' | 'failed';
  replyTo?: MessageReplyTo;
};

export type ChatListMessage =
  | ServerMessage
  | PendingImageMessage
  | PendingVideoMessage
  | PendingVoiceMessage;

/**
 * Sticker / compact GIF row: small cap, transparent bubble, no photo plate.
 * Prefer server `sticker: true`; also treat single non-album animated GIFs so legacy rows
 * (no JSON in `text`) still match face-pack sends.
 */
export function messageUsesStickerImageLayout(m: ChatListMessage): boolean {
  if (m.kind === 'image_pending') {
    if (m.sticker === true) return true;
    return m.mimeType === 'image/gif';
  }
  if (m.kind !== 'image') return false;
  if (m.sticker === true) return true;
  const multi = Array.isArray(m.mediaUrls) && m.mediaUrls.length >= 2;
  if (multi) return false;
  if (m.mimeType === 'image/gif') return true;
  const u = typeof m.mediaUrl === 'string' ? m.mediaUrl : '';
  return /\.gif($|[?#])/i.test(u);
}

/** Primary image URL for chat bubbles — animated GIF stickers use `mediaUrl`, not static thumbnails. */
export function imageMessageBubbleUri(m: ChatListMessage): string {
  if (m.kind === 'image_pending') return m.localPreviewUri;
  if (m.kind !== 'image') return '';
  if (Array.isArray(m.mediaUrls) && m.mediaUrls.length >= 2) {
    return m.mediaUrls[0] ?? '';
  }
  const media = typeof m.mediaUrl === 'string' ? m.mediaUrl.trim() : '';
  const thumb = typeof m.thumbnailUrl === 'string' ? m.thumbnailUrl.trim() : '';
  const isGif =
    m.mimeType === 'image/gif' ||
    /\.gif($|[?#])/i.test(media) ||
    /\.gif($|[?#])/i.test(thumb);
  if (messageUsesStickerImageLayout(m) && isGif && media) return media;
  return thumb || media;
}

/** Ensure tombstones always carry visible copy (socket/JSON may omit or null `text`). */
export function coerceDeletedTombstone(msg: ServerMessage): ServerMessage {
  if (msg.kind !== 'deleted') return msg;
  const ghostMod = 'ghostModerated' in msg && Boolean(msg.ghostModerated);
  const adminMod = 'adminModerated' in msg && Boolean(msg.adminModerated);
  const raw = typeof msg.text === 'string' ? msg.text.trim() : '';
  let text = 'This message was deleted';
  if (ghostMod) {
    text = 'Ghost deleted this message';
    if (raw.length > 0 && !(/ghost/i.test(raw) && /(removed|deleted)/i.test(raw))) {
      text = raw;
    }
  } else if (adminMod) {
    text = raw.length > 0 ? raw : 'Admin deleted this message';
  } else if (raw.length > 0) {
    text = raw;
  }
  return { ...msg, kind: 'deleted', text };
}

export type FetchMessagesResult = {
  messages: ServerMessage[];
  /** 1:1 DMs: other person’s `last_read_at` cursor (for your outgoing read receipts). */
  dmPeerLastReadAt: number | null;
};

export async function fetchMessages(
  userId: string,
  chatId: string,
  opts?: { limit?: number; before?: string }
): Promise<FetchMessagesResult> {
  const q = new URLSearchParams();
  if (opts?.limit) q.set('limit', String(opts.limit));
  if (opts?.before) q.set('before', opts.before);
  const qs = q.toString();
  const path = `/api/chats/${encodeURIComponent(chatId)}/messages${qs ? `?${qs}` : ''}`;

  return withCircleApiLocalFallback(async (api) => {
    const res = await fetch(`${api}${path}`, {
      headers: sessionHeaders(userId),
    });
    if (!res.ok) {
      throw new Error(`messages HTTP ${res.status}`);
    }
    const data = (await res.json()) as {
      ok?: boolean;
      messages?: ServerMessage[];
      dmPeerLastReadAt?: number;
    };
    const list = Array.isArray(data.messages) ? data.messages : [];
    const messages = list.map((m) => (m.kind === 'deleted' ? coerceDeletedTombstone(m) : m));
    const rawPeer = data.dmPeerLastReadAt;
    const dmPeerLastReadAt =
      typeof rawPeer === 'number' && Number.isFinite(rawPeer) ? rawPeer : null;
    return { messages, dmPeerLastReadAt };
  });
}

export async function recordChatMessageViews(
  userId: string,
  chatId: string,
  messageIds: string[],
  deviceFingerprint: string
): Promise<Record<string, number>> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/messages/views`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ messageIds, deviceFingerprint }),
  });
  if (!res.ok) {
    throw new Error(`message views HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; counts?: Record<string, number> };
  const counts = data.counts && typeof data.counts === 'object' ? data.counts : {};
  const out: Record<string, number> = {};
  for (const [id, n] of Object.entries(counts)) {
    const v = Number(n);
    if (Number.isFinite(v)) out[id] = Math.max(0, Math.floor(v));
  }
  return out;
}

export async function fetchMessageThreadReplies(
  userId: string,
  chatId: string,
  messageId: string,
  opts?: { limit?: number; before?: string }
): Promise<ServerMessage[]> {
  const api = circleApiBaseUrl();
  const q = new URLSearchParams();
  if (opts?.limit) q.set('limit', String(opts.limit));
  if (opts?.before) q.set('before', opts.before);
  const qs = q.toString();
  const url = `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/thread${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, { headers: sessionHeaders(userId) });
  if (!res.ok) {
    throw new Error(`thread HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; messages?: ServerMessage[] };
  const list = Array.isArray(data.messages) ? data.messages : [];
  return list.map((m) => (m.kind === 'deleted' ? coerceDeletedTombstone(m) : m));
}

export type MessageReadSummaryReader = {
  userId: string;
  displayName: string;
  avatarUrl: string | null;
};

export async function fetchMessageReadSummary(
  userId: string,
  chatId: string,
  messageId: string
): Promise<{ readers: MessageReadSummaryReader[]; unavailable?: boolean }> {
  const api = circleApiBaseUrl();
  const url = `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/read-summary`;
  const res = await fetch(url, { headers: sessionHeaders(userId) });
  const data = await readCircleApiJson<{
    ok?: boolean;
    readers?: Array<{ userId?: string; displayName?: string; avatarUrl?: string | null }>;
    unavailable?: boolean;
    error?: string;
  }>(res, 'read-summary');
  if (!res.ok) {
    const hint =
      res.status === 404
        ? 'read_summary_route_missing'
        : typeof data.error === 'string'
          ? data.error
          : undefined;
    throw new Error(apiErrorOrHttpFallback(hint, `read-summary HTTP ${res.status}`));
  }
  const raw = Array.isArray(data.readers) ? data.readers : [];
  const readers: MessageReadSummaryReader[] = raw.map((r) => ({
    userId: typeof r.userId === 'string' ? r.userId : '',
    displayName: typeof r.displayName === 'string' ? r.displayName : 'Member',
    avatarUrl: typeof r.avatarUrl === 'string' && r.avatarUrl.trim() ? r.avatarUrl.trim() : null,
  }));
  return { readers, unavailable: Boolean(data.unavailable) };
}

export type DiscussionSessionInfo = {
  hasSession: boolean;
  active: boolean;
  canClose: boolean;
  endsAt: number | null;
  closed: boolean;
  requesterUserId: string;
};

export type ActiveDiscussionSession = {
  rootMessageId: string;
  endsAt: number;
  openedAt: number;
  timeLeftLabel: string;
  previewText: string;
  rootSenderName: string;
  rootSentAt: number;
};

export async function fetchActiveDiscussionSessions(
  userId: string,
  chatId: string
): Promise<ActiveDiscussionSession[]> {
  const api = circleApiBaseUrl();
  const url = `${api}/api/chats/${encodeURIComponent(chatId)}/discussion-sessions`;
  const res = await fetch(url, { headers: sessionHeaders(userId) });
  const data = await readCircleApiJson<{ ok?: boolean; sessions?: unknown[]; error?: string }>(
    res,
    'discussion-sessions'
  );
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `discussion-sessions HTTP ${res.status}`
      )
    );
  }
  const raw = Array.isArray(data.sessions) ? data.sessions : [];
  return raw
    .map((row) => {
      const r = row as Record<string, unknown>;
      const rootMessageId = typeof r.rootMessageId === 'string' ? r.rootMessageId : '';
      if (!rootMessageId) return null;
      const endsAt = typeof r.endsAt === 'number' && Number.isFinite(r.endsAt) ? r.endsAt : 0;
      return {
        rootMessageId,
        endsAt,
        openedAt: typeof r.openedAt === 'number' && Number.isFinite(r.openedAt) ? r.openedAt : 0,
        timeLeftLabel:
          typeof r.timeLeftLabel === 'string' ? r.timeLeftLabel : '',
        previewText: typeof r.previewText === 'string' ? r.previewText : 'Earlier message',
        rootSenderName: typeof r.rootSenderName === 'string' ? r.rootSenderName : 'Member',
        rootSentAt: typeof r.rootSentAt === 'number' && Number.isFinite(r.rootSentAt) ? r.rootSentAt : 0,
      };
    })
    .filter((x): x is ActiveDiscussionSession => x != null);
}

export async function fetchDiscussionSession(
  userId: string,
  chatId: string,
  messageId: string
): Promise<DiscussionSessionInfo> {
  const api = circleApiBaseUrl();
  const url = `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/discussion-session`;
  const res = await fetch(url, { headers: sessionHeaders(userId) });
  const data = await readCircleApiJson<{
    ok?: boolean;
    active?: boolean;
    canClose?: boolean;
    endsAt?: number;
    closed?: boolean;
    requesterUserId?: string;
    error?: string;
  }>(res, 'discussion-session');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `discussion-session HTTP ${res.status}`
      )
    );
  }
  return {
    hasSession: Boolean(data.hasSession),
    active: Boolean(data.active),
    canClose: Boolean(data.canClose),
    endsAt: typeof data.endsAt === 'number' && Number.isFinite(data.endsAt) ? data.endsAt : null,
    closed: Boolean(data.closed),
    requesterUserId: typeof data.requesterUserId === 'string' ? data.requesterUserId : '',
  };
}

export async function closeDiscussionSessionApi(
  userId: string,
  chatId: string,
  messageId: string
): Promise<void> {
  const api = circleApiBaseUrl();
  const url = `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/discussion-session/close`;
  const res = await fetch(url, {
    method: 'POST',
    headers: sessionHeaders(userId),
  });
  const data = await readCircleApiJson<{ ok?: boolean; error?: string }>(res, 'discussion-session-close');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `discussion-session-close HTTP ${res.status}`
      )
    );
  }
}

export type RivennCoachMode = 'private' | 'global';
export type RivennPriorTurn = { role: 'user' | 'assistant'; text: string };

export async function postEddieCoach(
  userId: string,
  chatId: string,
  query: string,
  opts?: { mode?: RivennCoachMode; priorTurns?: RivennPriorTurn[] }
): Promise<{ text: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/eddie-coach`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({
      query,
      mode: opts?.mode === 'global' ? 'global' : 'private',
      priorTurns: Array.isArray(opts?.priorTurns) ? opts!.priorTurns.slice(-8) : [],
    }),
  });
  const data = await readCircleApiJson<{ ok?: boolean; text?: string; error?: string }>(res, 'Rivenn coach');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `eddie-coach HTTP ${res.status}`)
    );
  }
  const text = typeof data.text === 'string' ? data.text : '';
  return { text };
}

export async function postMessage(
  userId: string,
  chatId: string,
  body: Record<string, unknown>
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/messages`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as {
    ok?: boolean;
    message?: ServerMessage;
    agentReply?: ServerMessage;
    ghostModerationReply?: ServerMessage;
    error?: string;
  };
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `post HTTP ${res.status}`));
  }
  if (!data.message) {
    throw new Error('No message in response');
  }
  const msg = data.message;
  if (data.agentReply && typeof data.agentReply === 'object') {
    (msg as ServerMessage & { agentReply?: ServerMessage }).agentReply = data.agentReply;
  }
  if (data.ghostModerationReply && typeof data.ghostModerationReply === 'object') {
    (msg as ServerMessage & { ghostModerationReply?: ServerMessage }).ghostModerationReply =
      data.ghostModerationReply;
  }
  return msg;
}

export async function patchVoiceMessageTranscript(
  userId: string,
  chatId: string,
  messageId: string,
  voiceTranscript: string
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/voice-transcript`,
    {
      method: 'PATCH',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ voiceTranscript }),
    }
  );
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `voice-transcript HTTP ${res.status}`
      )
    );
  }
  if (!data.message) {
    throw new Error('No message in response');
  }
  return data.message;
}

export async function setGhostMessagePublic(
  userId: string,
  chatId: string,
  messageId: string,
  ghostPublic: boolean
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/ghost-public`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ ghostPublic }),
    }
  );
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `ghost-public HTTP ${res.status}`)
    );
  }
  if (!data.message) {
    throw new Error('No message in response');
  }
  return data.message;
}

export async function deleteMessage(
  userId: string,
  chatId: string,
  messageId: string
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'DELETE',
      headers: sessionHeaders(userId),
    }
  );
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) {
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `delete HTTP ${res.status}`));
  }
  if (!data.message) {
    throw new Error('No message in delete response');
  }
  return coerceDeletedTombstone(data.message);
}

/** Moderator: hide a message from specific chat members (others still see it). */
export async function hideMessageForUsersApi(
  userId: string,
  chatId: string,
  messageId: string,
  targetUserIds: string[]
): Promise<{ hiddenUserIds: string[] }> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/hide-for-users`,
    {
      method: 'POST',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ userIds: targetUserIds }),
    }
  );
  const data = (await res.json()) as {
    ok?: boolean;
    hiddenUserIds?: string[];
    error?: string;
  };
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `hide HTTP ${res.status}`)
    );
  }
  return { hiddenUserIds: Array.isArray(data.hiddenUserIds) ? data.hiddenUserIds : targetUserIds };
}

/** Sender restores their own deleted message within the 5-minute recall window. */
export async function recallMessage(
  userId: string,
  chatId: string,
  messageId: string
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/recall`,
    {
      method: 'POST',
      headers: sessionHeaders(userId),
    }
  );
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `recall HTTP ${res.status}`)
    );
  }
  if (!data.message) {
    throw new Error('No message in recall response');
  }
  return data.message;
}

/** Sender edits their own text message; server marks it edited (pencil). */
export async function editMessageText(
  userId: string,
  chatId: string,
  messageId: string,
  text: string
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(
    `${api}/api/chats/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
    {
      method: 'PATCH',
      headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    }
  );
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `edit HTTP ${res.status}`)
    );
  }
  if (!data.message) {
    throw new Error('No message in edit response');
  }
  return data.message;
}

export async function createPoll(
  userId: string,
  chatId: string,
  question: string,
  options: string[]
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/polls`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ question, options }),
  });
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `poll HTTP ${res.status}`));
  if (!data.message) throw new Error('No poll message in response');
  return data.message;
}

export async function votePoll(
  userId: string,
  chatId: string,
  pollId: string,
  optionId: string
): Promise<ServerMessage> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/chats/${encodeURIComponent(chatId)}/polls/${encodeURIComponent(pollId)}/vote`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ optionId }),
  });
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `vote HTTP ${res.status}`));
  if (!data.message) throw new Error('No poll message in vote response');
  return data.message;
}
