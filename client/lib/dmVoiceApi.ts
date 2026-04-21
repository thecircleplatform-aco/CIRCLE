import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { getMemoryAccessToken } from './circleSession';

export async function ringDmVoiceInvite(input: {
  peerUserId: string;
  meetingId: string;
  callerDisplayName: string;
}): Promise<void> {
  const api = circleApiBaseUrl();
  const token = getMemoryAccessToken();
  if (!token) throw new Error('Not signed in.');
  const res = await fetch(`${api}/api/voice/dm/ring`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({
      peerUserId: input.peerUserId,
      meetingId: input.meetingId,
      callerDisplayName: input.callerDisplayName,
    }),
  });
  const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
  if (!res.ok || !data.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `ring HTTP ${res.status}`)
    );
  }
}
