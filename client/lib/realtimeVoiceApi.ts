import Constants from 'expo-constants';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import {
  getMemoryAccessToken,
  refreshAccessTokenForced,
  refreshAccessTokenIfStale,
} from './circleSession';

/**
 * Base URL for the Cloudflare `realtime-voice` worker.
 * Prefer Metro-inlined `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` so `client/.env` wins over a stale
 * web manifest (`Constants.expoConfig.extra` can lag until cache is cleared) — same order as
 * `circleApiBaseUrl()`.
 */
/** Workers expose routes at the hostname root; `/api` suffix breaks `/createDirectCall` → 404 not_found. */
function normalizeWorkerBaseUrl(raw: string): string {
  let u = raw.trim().replace(/\/+$/, '');
  if (/\/api$/i.test(u)) u = u.replace(/\/api$/i, '');
  return u.replace(/\/+$/, '');
}

function workerBaseUrl(): string {
  const fromEnv = process.env.EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL?.trim() || '';
  if (fromEnv) {
    const n = normalizeWorkerBaseUrl(fromEnv);
    if (n && !/^https?:\/\//i.test(n)) return '';
    return n;
  }
  const fromExtra = Constants.expoConfig?.extra?.realtimeVoiceWorkerUrl;
  if (typeof fromExtra === 'string' && fromExtra.trim()) {
    return normalizeWorkerBaseUrl(fromExtra);
  }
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

async function workerPostJson(path: string, body: Record<string, unknown>): Promise<{
  res: Response;
  data: Record<string, unknown>;
}> {
  await refreshAccessTokenIfStale();
  const base = workerBaseUrl();
  if (!base) throw new Error('Set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to your Worker URL.');
  const url = `${base}${path.startsWith('/') ? path : `/${path}`}`;
  const exec = () =>
    fetch(url, {
      method: 'POST',
      headers: authHeader(),
      body: JSON.stringify(body),
    });
  let res = await exec();
  let data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (res.status === 401) {
    await refreshAccessTokenForced();
    res = await exec();
    data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  }
  return { res, data };
}

export type RealtimeRoomKind = 'voice' | 'video';

export type CreateRealtimeVoiceRoomResult = {
  meetingId: string;
  authToken: string;
  participantId: string;
  kind: RealtimeRoomKind;
};

export type JoinRealtimeVoiceRoomResult = {
  meetingId: string;
  authToken: string;
  participantId: string;
  kind: RealtimeRoomKind;
};

export type JoinRealtimeVoiceRoomInput =
  | { meetingId: string; circleId?: string | null; kind?: RealtimeRoomKind }
  | { meetingId?: string; circleId: string; kind?: RealtimeRoomKind };

function normalizeRoomKind(raw: unknown): RealtimeRoomKind {
  return String(raw || 'voice').trim().toLowerCase() === 'video' ? 'video' : 'voice';
}

/** POST /createDirectCall — 1:1 RealtimeKit meeting (host + one peer_user_id). */
export async function createDirectRealtimeVoiceRoom(body: {
  peerUserId: string;
  title?: string;
}): Promise<CreateRealtimeVoiceRoomResult> {
  const { res, data } = await workerPostJson('/createDirectCall', body as Record<string, unknown>);
  const meetingId = String(data.meetingId ?? '');
  const authToken = String(data.authToken ?? '');
  const participantId = String(data.participantId ?? '');
  const ok = Boolean(data.ok);
  if (!res.ok || !ok || !meetingId || !authToken) {
    if (res.status === 404 && String(data.error) === 'not_found') {
      throw new Error(
        'Voice worker URL is wrong (404). Set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to the worker root, e.g. https://…workers.dev with no /api path, then restart Expo.'
      );
    }
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `createDirectCall HTTP ${res.status}`));
  }
  return { meetingId, authToken, participantId, kind: 'voice' };
}

/** POST /createRoom on the Cloudflare Worker (not the Node Circle API). */
export async function createRealtimeVoiceRoom(body?: {
  title?: string;
  circleId?: string | null;
  recordOnStart?: boolean;
  /** 'voice' (audio-only) | 'video' (camera + mic). Defaults to 'voice'. */
  kind?: RealtimeRoomKind;
}): Promise<CreateRealtimeVoiceRoomResult> {
  const requestBody = {
    ...(body ?? {}),
    kind: normalizeRoomKind(body?.kind),
  };
  const { res, data } = await workerPostJson('/createRoom', requestBody as Record<string, unknown>);
  const meetingId = String(data.meetingId ?? '');
  const authToken = String(data.authToken ?? '');
  const participantId = String(data.participantId ?? '');
  const ok = Boolean(data.ok);
  if (!res.ok || !ok || !meetingId || !authToken) {
    if (res.status === 404 && String(data.error) === 'not_found') {
      throw new Error(
        'Voice worker URL is wrong (404). Set EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to the worker root (no /api), then restart Expo.'
      );
    }
    throw new Error(apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `createRoom HTTP ${res.status}`));
  }
  return { meetingId, authToken, participantId, kind: normalizeRoomKind(data.kind ?? requestBody.kind) };
}

/** POST /joinRoom */
export async function joinRealtimeVoiceRoom(
  input: string | JoinRealtimeVoiceRoomInput
): Promise<JoinRealtimeVoiceRoomResult> {
  const bodyIn =
    typeof input === 'string'
      ? { meetingId: input, kind: 'voice' as RealtimeRoomKind }
      : {
          meetingId: input.meetingId?.trim() || undefined,
          circleId: input.circleId?.trim() || undefined,
          kind: normalizeRoomKind(input.kind),
        };
  const { res, data } = await workerPostJson('/joinRoom', bodyIn as Record<string, unknown>);
  if (!res.ok || !data.ok || !data.authToken) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `joinRoom HTTP ${res.status}`)
    );
  }
  return {
    meetingId: String(data.meetingId ?? bodyIn.meetingId ?? ''),
    authToken: String(data.authToken),
    participantId: String(data.participantId ?? ''),
    kind: normalizeRoomKind(data.kind ?? bodyIn.kind),
  };
}

/** POST /leaveRoom — updates Neon counts / ended_at (best-effort). */
export async function leaveRealtimeVoiceRoom(meetingId: string, endForEveryone = false): Promise<void> {
  if (!workerBaseUrl()) return;
  try {
    await workerPostJson('/leaveRoom', { meetingId, endForEveryone } as Record<string, unknown>);
  } catch {
    /* non-fatal */
  }
}
