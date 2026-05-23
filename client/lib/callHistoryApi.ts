import { circleApiBaseUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { readJsonObjectSafe } from './httpJson';

export type CallHistoryItem = {
  id: string;
  kind: string;
  roomId: string | null;
  meetingId: string | null;
  peerUserId: string | null;
  circleId: string | null;
  startedAt: number;
  endedAt: number | null;
  outcome: string;
  durationSeconds: number;
};

export async function fetchCallHistoryApi(userId: string, limit = 50): Promise<CallHistoryItem[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/calls/history?limit=${limit}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'call_history');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `history HTTP ${res.status}`)
    );
  }
  const items = Array.isArray(data.items) ? data.items : [];
  return items.map((r: Record<string, unknown>) => ({
    id: String(r.id),
    kind: String(r.kind || 'voice'),
    roomId: r.roomId != null ? String(r.roomId) : null,
    meetingId: r.meetingId != null ? String(r.meetingId) : null,
    peerUserId: r.peerUserId != null ? String(r.peerUserId) : null,
    circleId: r.circleId != null ? String(r.circleId) : null,
    startedAt: Number(r.startedAt || 0),
    endedAt: r.endedAt != null ? Number(r.endedAt) : null,
    outcome: String(r.outcome || 'completed'),
    durationSeconds: Number(r.durationSeconds || 0),
  }));
}
