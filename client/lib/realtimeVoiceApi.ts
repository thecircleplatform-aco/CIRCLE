import Constants from 'expo-constants';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { getMemoryAccessToken } from './circleSession';

function workerBaseUrl(): string {
  const fromExtra = Constants.expoConfig?.extra?.realtimeVoiceWorkerUrl;
  if (typeof fromExtra === 'string' && fromExtra.trim()) {
    return fromExtra.trim().replace(/\/$/, '');
  }
  const w = process.env.EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL?.trim() || '';
  if (w) return w.replace(/\/$/, '');
  return '';
}

export function hasRealtimeVoiceWorkerUrl(): boolean {
  return Boolean(workerBaseUrl());
}

function authHeader(): HeadersInit {
  const token = getMemoryAccessToken();
  const h: Record<string, string> = { 'Content-Type': 'application/json' };
  if (token) h.Authorization = `Bearer ${token}`;
  return h;
}

export type CreateRealtimeVoiceRoomResult = {
  meetingId: string;
  authToken: string;
  participantId: string;
};

export type JoinRealtimeVoiceRoomResult = {
  meetingId: string;
  authToken: string;
  participantId: string;
};

export type JoinRealtimeVoiceRoomInput =
  | { meetingId: string; circleId?: string | null }
  | { meetingId?: string; circleId: string };

/** POST /createDirectCall — 1:1 RealtimeKit meeting (host + one peer_user_id). */
export async function createDirectRealtimeVoiceRoom(body: {
  peerUserId: string;
  title?: string;
}): Promise<CreateRealtimeVoiceRoomResult> {
  const base = workerBaseUrl();
  if (!base) throw new Error('Set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to your Worker URL.');
  const res = await fetch(`${base}/createDirectCall`, {
    method: 'POST',
    headers: authHeader(),
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    meetingId?: string;
    authToken?: string;
    participantId?: string;
  };
  if (!res.ok || !data.ok || !data.meetingId || !data.authToken) {
    throw new Error(apiErrorOrHttpFallback(data.error, `createDirectCall HTTP ${res.status}`));
  }
  return {
    meetingId: data.meetingId,
    authToken: data.authToken,
    participantId: String(data.participantId ?? ''),
  };
}

/** POST /createRoom on the Cloudflare Worker (not the Node Circle API). */
export async function createRealtimeVoiceRoom(body?: {
  title?: string;
  circleId?: string | null;
  recordOnStart?: boolean;
}): Promise<CreateRealtimeVoiceRoomResult> {
  const base = workerBaseUrl();
  if (!base) throw new Error('Set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to your Worker URL.');
  const res = await fetch(`${base}/createRoom`, {
    method: 'POST',
    headers: authHeader(),
    body: JSON.stringify(body ?? {}),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    meetingId?: string;
    authToken?: string;
    participantId?: string;
  };
  if (!res.ok || !data.ok || !data.meetingId || !data.authToken) {
    throw new Error(apiErrorOrHttpFallback(data.error, `createRoom HTTP ${res.status}`));
  }
  return {
    meetingId: data.meetingId,
    authToken: data.authToken,
    participantId: String(data.participantId ?? ''),
  };
}

/** POST /joinRoom */
export async function joinRealtimeVoiceRoom(
  input: string | JoinRealtimeVoiceRoomInput
): Promise<JoinRealtimeVoiceRoomResult> {
  const body =
    typeof input === 'string'
      ? { meetingId: input }
      : {
          meetingId: input.meetingId?.trim() || undefined,
          circleId: input.circleId?.trim() || undefined,
        };
  const base = workerBaseUrl();
  if (!base) throw new Error('Set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to your Worker URL.');
  const res = await fetch(`${base}/joinRoom`, {
    method: 'POST',
    headers: authHeader(),
    body: JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as {
    ok?: boolean;
    error?: string;
    meetingId?: string;
    authToken?: string;
    participantId?: string;
  };
  if (!res.ok || !data.ok || !data.authToken) {
    throw new Error(apiErrorOrHttpFallback(data.error, `joinRoom HTTP ${res.status}`));
  }
  return {
    meetingId: data.meetingId ?? body.meetingId ?? '',
    authToken: data.authToken,
    participantId: String(data.participantId ?? ''),
  };
}

/** POST /leaveRoom — updates Neon counts / ended_at (best-effort). */
export async function leaveRealtimeVoiceRoom(meetingId: string, endForEveryone = false): Promise<void> {
  const base = workerBaseUrl();
  if (!base) return;
  try {
    await fetch(`${base}/leaveRoom`, {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify({ meetingId, endForEveryone }),
    });
  } catch {
    /* non-fatal */
  }
}
