import { io, type Socket } from 'socket.io-client';

import { getMemoryAccessToken } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';

function authPayload(userId: string, accessToken: string | null | undefined) {
  const token = (accessToken ?? getMemoryAccessToken() ?? '').trim();
  // Always include `userId` for legacy servers; include `token` when available for strict auth.
  return token ? { token, userId } : { userId };
}

type VoicePresencePayload = {
  roomId: string;
  participants: Array<{ socketId: string; userId: string; muted: boolean }>;
  joinedUserId?: string;
  leftUserId?: string;
};

export type VoiceSignalPayload = {
  roomId: string;
  fromSocketId: string;
  fromUserId: string;
  signalType: 'offer' | 'answer' | 'ice-candidate';
  payload: unknown;
};

let socket: Socket | null = null;
let socketUserId: string | null = null;
const signalingJoinedRoomIds = new Set<string>();

function voiceNamespaceUrl(): string {
  const base = circleApiBaseUrl().replace(/\/$/, '');
  return `${base}/voice`;
}

/**
 * Socket.IO `/voice` namespace — used for live call presence and WebRTC signaling.
 * Auth: Bearer token when available, else `userId` (matches server handshake fallback).
 */
export function ensureVoiceSignalingSocket(
  userId: string,
  accessToken?: string | null
): Socket {
  if (socket && socketUserId === userId && socket.connected) {
    return socket;
  }
  if (socket) {
    try {
      socket.removeAllListeners();
      socket.disconnect();
    } catch {
      /* */
    }
    socket = null;
  }
  socketUserId = userId;
  socket = io(voiceNamespaceUrl(), {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 12,
    reconnectionDelay: 800,
    timeout: 20000,
    auth: authPayload(userId, accessToken),
  });
  socket.on('connect_error', (err) => {
    console.warn('[voice-signal] connect_error', err?.message);
  });
  return socket;
}

export function disconnectVoiceSignaling(): void {
  signalingJoinedRoomIds.clear();
  socketUserId = null;
  if (!socket) return;
  try {
    socket.removeAllListeners();
    socket.disconnect();
  } catch {
    /* */
  }
  socket = null;
}

export async function joinVoiceSignalingRoom(
  userId: string,
  roomId: string,
  accessToken?: string | null
): Promise<Array<{ socketId: string; userId: string; muted: boolean }>> {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  if (!s.connected) {
    await new Promise<void>((resolve, reject) => {
      s.once('connect', () => resolve());
      s.once('connect_error', (e) => reject(e instanceof Error ? e : new Error(String(e))));
    });
  }
  return new Promise<Array<{ socketId: string; userId: string; muted: boolean }>>((resolve, reject) => {
    s.emit(
      'voice:join_room',
      { roomId },
      (ack: { ok?: boolean; error?: string; roomId?: string; participants?: Array<{ socketId: string; userId: string; muted: boolean }> } | undefined) => {
        if (ack?.ok) {
          signalingJoinedRoomIds.add(roomId);
          resolve(Array.isArray(ack.participants) ? ack.participants : []);
        } else {
          reject(new Error(ack?.error || 'voice_join_failed'));
        }
      }
    );
  });
}

export async function leaveVoiceSignalingRoom(userId: string, roomId: string): Promise<void> {
  if (!socket?.connected || socketUserId !== userId) {
    signalingJoinedRoomIds.delete(roomId);
    if (signalingJoinedRoomIds.size === 0) disconnectVoiceSignaling();
    return;
  }
  await new Promise<void>((resolve) => {
    const t = setTimeout(resolve, 2500);
    socket!.emit('voice:leave_room', { roomId }, () => {
      clearTimeout(t);
      resolve();
    });
  });
  signalingJoinedRoomIds.delete(roomId);
  if (signalingJoinedRoomIds.size === 0) {
    disconnectVoiceSignaling();
  }
}

export function subscribeVoicePresence(
  userId: string,
  handler: (payload: VoicePresencePayload) => void,
  accessToken?: string | null
): () => void {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  const fn = (payload: VoicePresencePayload) => {
    handler(payload);
  };
  s.on('voice:presence', fn);
  return () => {
    s.off('voice:presence', fn);
  };
}

export function subscribeVoiceSignal(
  userId: string,
  handler: (payload: VoiceSignalPayload) => void,
  accessToken?: string | null
): () => void {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  const fn = (payload: VoiceSignalPayload) => {
    handler(payload);
  };
  s.on('voice:signal', fn);
  return () => {
    s.off('voice:signal', fn);
  };
}

export function sendVoiceSignal(
  userId: string,
  roomId: string,
  toSocketId: string,
  signalType: 'offer' | 'answer' | 'ice-candidate',
  payload: unknown,
  accessToken?: string | null
): Promise<void> {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  return new Promise((resolve, reject) => {
    s.emit(
      'voice:signal',
      { roomId, toSocketId, signalType, payload },
      (ack: { ok?: boolean; error?: string } | undefined) => {
        if (ack?.ok) resolve();
        else reject(new Error(ack?.error || 'signal_failed'));
      }
    );
  });
}

/** Ephemeral Socket.IO room for DM / invite flows that have no SQLite `voice_rooms` row. */
const RT_SIGN_PREFIX = 'rtv:';

/**
 * Maps an active RealtimeKit call to the `/voice` namespace room used for signaling + live chat.
 */
export function voiceSignalingRoomIdForCall(sqliteVoiceRoomId: string, meetingId: string): string {
  const r = String(sqliteVoiceRoomId || '').trim();
  if (r) return r;
  return `${RT_SIGN_PREFIX}${String(meetingId || '').trim()}`;
}

export type VoiceRoomChatMessage = {
  id: string;
  roomId: string;
  userId: string;
  text: string;
  sentAt: number;
};

export type VoiceModerationEvent =
  | { type: 'host_muted'; roomId: string; actorUserId?: string; targetUserId?: string; muted?: boolean }
  | { type: 'kicked'; roomId: string; actorUserId?: string; targetUserId?: string }
  | { type: 'room_ended'; roomId: string; actorUserId?: string };

export function subscribeVoiceRoomChat(
  userId: string,
  handler: (payload: VoiceRoomChatMessage) => void,
  accessToken?: string | null
): () => void {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  const fn = (payload: VoiceRoomChatMessage) => {
    handler(payload);
  };
  s.on('voice:room_chat', fn);
  return () => {
    s.off('voice:room_chat', fn);
  };
}

async function waitVoiceSocketConnected(s: Socket): Promise<void> {
  if (s.connected) return;
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('voice_socket_connect_timeout')), 20000);
    s.once('connect', () => {
      clearTimeout(t);
      resolve();
    });
    s.once('connect_error', (e) => {
      clearTimeout(t);
      reject(e instanceof Error ? e : new Error(String(e)));
    });
  });
}

export async function sendVoiceRoomChat(
  userId: string,
  roomId: string,
  text: string,
  accessToken?: string | null
): Promise<VoiceRoomChatMessage> {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  await waitVoiceSocketConnected(s);
  const body = String(text || '').trim();
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error('chat_ack_timeout')), 15000);
    s.emit(
      'voice:room_chat_send',
      { roomId, text: body },
      (ack: { ok?: boolean; error?: string; message?: VoiceRoomChatMessage } | undefined) => {
        clearTimeout(t);
        if (ack?.ok && ack.message) resolve(ack.message);
        else reject(new Error(ack?.error || 'chat_send_failed'));
      }
    );
  });
}

export function subscribeVoiceModerationEvents(
  userId: string,
  handler: (event: VoiceModerationEvent) => void,
  accessToken?: string | null
): () => void {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  const onHostMuted = (payload: { roomId: string; actorUserId?: string; targetUserId?: string; muted?: boolean }) =>
    handler({ type: 'host_muted', ...payload });
  const onKicked = (payload: { roomId: string; actorUserId?: string; targetUserId?: string }) =>
    handler({ type: 'kicked', ...payload });
  const onRoomEnded = (payload: { roomId: string; actorUserId?: string }) =>
    handler({ type: 'room_ended', ...payload });
  s.on('voice:host_muted', onHostMuted);
  s.on('voice:kicked', onKicked);
  s.on('voice:room_ended', onRoomEnded);
  return () => {
    s.off('voice:host_muted', onHostMuted);
    s.off('voice:kicked', onKicked);
    s.off('voice:room_ended', onRoomEnded);
  };
}
