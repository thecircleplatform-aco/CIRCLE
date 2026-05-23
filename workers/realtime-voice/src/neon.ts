import { neon } from '@neondatabase/serverless';

export type NeonSql = ReturnType<typeof neon>;

export function createNeon(sqlConnectionString: string): NeonSql {
  return neon(sqlConnectionString);
}

export type RealtimeCallKind = 'circle' | 'direct' | 'circle_video';

export const DEFAULT_MAX_VOICE = 50;
export const DEFAULT_MAX_VIDEO = 12;
export const DEFAULT_MAX_DIRECT = 2;

export function defaultMaxParticipants(callKind: RealtimeCallKind): number {
  if (callKind === 'direct') return DEFAULT_MAX_DIRECT;
  if (callKind === 'circle_video') return DEFAULT_MAX_VIDEO;
  return DEFAULT_MAX_VOICE;
}

export async function insertSessionStart(
  sql: NeonSql,
  row: {
    meetingId: string;
    title: string | null;
    circleId: string | null;
    hostUserId: string;
    peerUserId?: string | null;
    callKind?: RealtimeCallKind;
    maxParticipants?: number;
    visibility?: string;
    waitingRoom?: boolean;
  }
): Promise<void> {
  const peer = row.peerUserId ?? null;
  const kind = row.callKind ?? 'circle';
  const maxP = row.maxParticipants ?? defaultMaxParticipants(kind);
  const visibility = row.visibility ?? 'circle';
  const waitingRoom = row.waitingRoom ? 1 : 0;
  await sql`
    INSERT INTO voice_realtime_sessions (
      meeting_id, title, circle_id, host_user_id, peer_user_id, call_kind,
      started_at, ended_at, participant_count, max_participants, visibility, waiting_room
    )
    VALUES (
      ${row.meetingId}, ${row.title}, ${row.circleId}, ${row.hostUserId}, ${peer}, ${kind},
      now(), NULL, 1, ${maxP}, ${visibility}, ${waitingRoom}
    )
  `;
}

export async function bumpJoinCount(sql: NeonSql, meetingId: string): Promise<void> {
  await sql`
    UPDATE voice_realtime_sessions
    SET participant_count = participant_count + 1
    WHERE meeting_id = ${meetingId} AND ended_at IS NULL
  `;
}

export async function getActiveMeetingByCircle(
  sql: NeonSql,
  circleId: string,
  callKind: 'circle' | 'circle_video' = 'circle'
): Promise<{ meetingId: string; participantCount: number; maxParticipants: number } | null> {
  const rows = await sql<
    { meeting_id: string; participant_count: number; max_participants: number | null }[]
  >`
    SELECT meeting_id, participant_count, max_participants
    FROM voice_realtime_sessions
    WHERE circle_id = ${circleId}
      AND call_kind = ${callKind}
      AND ended_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1
  `;
  const row = rows[0];
  if (!row?.meeting_id) return null;
  const kind: RealtimeCallKind = callKind === 'circle_video' ? 'circle_video' : 'circle';
  return {
    meetingId: row.meeting_id,
    participantCount: Number(row.participant_count ?? 0),
    maxParticipants: Number(row.max_participants ?? defaultMaxParticipants(kind)),
  };
}

export type VoiceSessionRow = {
  participantCount: number;
  maxParticipants: number;
  callKind: RealtimeCallKind;
  hostUserId: string;
  peerUserId: string | null;
};

export async function getActiveSessionByMeeting(
  sql: NeonSql,
  meetingId: string
): Promise<VoiceSessionRow | null> {
  const rows = await sql<
    {
      participant_count: number;
      call_kind: string | null;
      host_user_id: string;
      peer_user_id: string | null;
      max_participants: number | null;
    }[]
  >`
    SELECT participant_count, call_kind, host_user_id, peer_user_id, max_participants
    FROM voice_realtime_sessions
    WHERE meeting_id = ${meetingId}
      AND ended_at IS NULL
    LIMIT 1
  `;
  const row = rows[0];
  if (!row) return null;
  const rawKind = String(row.call_kind || 'circle').toLowerCase();
  const callKind: RealtimeCallKind =
    rawKind === 'direct' ? 'direct' : rawKind === 'circle_video' ? 'circle_video' : 'circle';
  const maxParticipants = Number(row.max_participants ?? defaultMaxParticipants(callKind));
  return {
    participantCount: Number(row.participant_count ?? 0),
    maxParticipants,
    callKind,
    hostUserId: String(row.host_user_id || ''),
    peerUserId: row.peer_user_id != null ? String(row.peer_user_id) : null,
  };
}

export async function markSessionEnded(sql: NeonSql, meetingId: string): Promise<void> {
  await sql`
    UPDATE voice_realtime_sessions
    SET ended_at = now()
    WHERE meeting_id = ${meetingId}
  `;
}

export async function decrementOrEnd(sql: NeonSql, meetingId: string): Promise<void> {
  await sql`
    UPDATE voice_realtime_sessions
    SET participant_count = GREATEST(0, participant_count - 1)
    WHERE meeting_id = ${meetingId}
  `;
  await sql`
    UPDATE voice_realtime_sessions
    SET ended_at = now()
    WHERE meeting_id = ${meetingId} AND participant_count = 0 AND ended_at IS NULL
  `;
}
