import { sessionHeaders } from './circleSession';
import type { MessageReplyTo } from './replyTypes';
import { circleApiBaseUrl } from './voiceSend';

export type ServerMessage =
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderAvatarUrl?: string;
      status?: string;
      clientUploadId?: string;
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
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderAvatarUrl?: string;
      status?: string;
      clientUploadId?: string;
      kind: 'deleted';
      text: string;
      deletedForEveryone?: true;
      replyTo?: MessageReplyTo;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderAvatarUrl?: string;
      status?: string;
      clientUploadId?: string;
      kind?: 'text';
      text: string;
      replyTo?: MessageReplyTo;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderAvatarUrl?: string;
      status?: string;
      clientUploadId?: string;
      kind: 'voice';
      mimeType: string;
      durationMs: number;
      mediaUrl?: string;
      audioBase64?: string;
      voiceTranscript?: string;
      replyTo?: MessageReplyTo;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderAvatarUrl?: string;
      status?: string;
      clientUploadId?: string;
      kind: 'image';
      mediaUrl: string;
      thumbnailUrl?: string;
      width?: number;
      height?: number;
      replyTo?: MessageReplyTo;
    }
  | {
      id: string;
      sentAt: number;
      senderId?: string;
      senderDisplayName?: string;
      senderAvatarUrl?: string;
      status?: string;
      clientUploadId?: string;
      kind: 'video';
      mediaUrl: string;
      mimeType: string;
      width?: number;
      height?: number;
      durationMs?: number;
      replyTo?: MessageReplyTo;
    };

/** Local-only row while image uploads; replaced when server message arrives */
export type PendingImageMessage = {
  id: string;
  sentAt: number;
  kind: 'image_pending';
  localPreviewUri: string;
  width?: number;
  height?: number;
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

/** Ensure tombstones always carry visible copy (socket/JSON may omit or null `text`). */
export function coerceDeletedTombstone(msg: ServerMessage): ServerMessage {
  if (msg.kind !== 'deleted') return msg;
  const text =
    typeof msg.text === 'string' && msg.text.trim().length > 0
      ? msg.text.trim()
      : 'This message was deleted';
  return { ...msg, kind: 'deleted', text };
}

export async function fetchMessages(
  userId: string,
  chatId: string,
  opts?: { limit?: number; before?: string }
): Promise<ServerMessage[]> {
  const api = circleApiBaseUrl();
  const q = new URLSearchParams();
  if (opts?.limit) q.set('limit', String(opts.limit));
  if (opts?.before) q.set('before', opts.before);
  const qs = q.toString();
  const url = `${api}/api/chats/${encodeURIComponent(chatId)}/messages${qs ? `?${qs}` : ''}`;
  const res = await fetch(url, {
    headers: sessionHeaders(userId),
  });
  if (!res.ok) {
    throw new Error(`messages HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; messages?: ServerMessage[] };
  const list = Array.isArray(data.messages) ? data.messages : [];
  return list.map((m) => (m.kind === 'deleted' ? coerceDeletedTombstone(m) : m));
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
  const data = (await res.json()) as { ok?: boolean; message?: ServerMessage; error?: string };
  if (!res.ok) {
    throw new Error(data.error || `post HTTP ${res.status}`);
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
    throw new Error(data.error || `delete HTTP ${res.status}`);
  }
  if (!data.message) {
    throw new Error('No message in delete response');
  }
  return coerceDeletedTombstone(data.message);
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
  if (!res.ok) throw new Error(data.error || `poll HTTP ${res.status}`);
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
  if (!res.ok) throw new Error(data.error || `vote HTTP ${res.status}`);
  if (!data.message) throw new Error('No poll message in vote response');
  return data.message;
}
