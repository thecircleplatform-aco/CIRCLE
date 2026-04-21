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
): Promise<void> {
  const s = ensureVoiceSignalingSocket(userId, accessToken);
  if (!s.connected) {
    await new Promise<void>((resolve, reject) => {
      s.once('connect', () => resolve());
      s.once('connect_error', (e) => reject(e instanceof Error ? e : new Error(String(e))));
    });
  }
  await new Promise<void>((resolve, reject) => {
    s.emit(
      'voice:join_room',
      { roomId },
      (ack: { ok?: boolean; error?: string; roomId?: string } | undefined) => {
        if (ack?.ok) {
          signalingJoinedRoomIds.add(roomId);
          resolve();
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
