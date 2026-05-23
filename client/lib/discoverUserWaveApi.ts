import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';

async function readJsonObjectSafe(res: Response, label: string): Promise<Record<string, unknown>> {
  try {
    const data = await res.json();
    return data && typeof data === 'object' && !Array.isArray(data) ? (data as Record<string, unknown>) : {};
  } catch {
    return { error: `${label} invalid_json` };
  }
}

export type WaveDiscoverUserResult = {
  chatId: string;
  peerUserId: string;
  messageSent?: boolean;
  rateLimited?: boolean;
};

/** Send a wave DM (server) or fall back to opening DM only when endpoint is unavailable. */
export async function waveDiscoverUserApi(
  userId: string,
  peerUserId: string
): Promise<WaveDiscoverUserResult> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/users/${encodeURIComponent(peerUserId.trim())}/wave`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({}),
  });
  const data = await readJsonObjectSafe(res, 'user_wave');
  if (res.status === 429) {
    return {
      chatId: String(data.chatId ?? ''),
      peerUserId: peerUserId.trim(),
      rateLimited: true,
    };
  }
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `user_wave HTTP ${res.status}`)
    );
  }
  return {
    chatId: String(data.chatId ?? ''),
    peerUserId: String(data.peerUserId ?? peerUserId).trim(),
    messageSent: Boolean(data.messageSent ?? data.ok),
  };
}
