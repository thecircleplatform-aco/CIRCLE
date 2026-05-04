import { neon } from '@neondatabase/serverless';

export type NeonSql = ReturnType<typeof neon>;

export function createNeon(sqlConnectionString: string): NeonSql {
  return neon(sqlConnectionString);
}

export type RealtimeCallKind = 'circle' | 'direct' | 'circle_video';

export async function insertSessionStart(
  sql: NeonSql,
  row: {
    meetingId: string;
    title: string | null;
    circleId: string | null;
    hostUserId: string;
    peerUserId?: string | null;
    callKind?: RealtimeCallKind;
  }
): Promise<void> {
  const peer = row.peerUserId ?? null;
  const kind = row.callKind ?? 'circle';
  await sql`
    INSERT INTO voice_realtime_sessions (
      meeting_id, title, circle_id, host_user_id, peer_user_id, call_kind, started_at, ended_at, participant_count
    )
    VALUES (${row.meetingId}, ${row.title}, ${row.circleId}, ${row.hostUserId}, ${peer}, ${kind}, now(), NULL, 1)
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
): Promise<{ meetingId: string; participantCount: number } | null> {
  const rows = await sql<{ meeting_id: string; participant_count: number }[]>`
    SELECT meeting_id, participant_count
    FROM voice_realtime_sessions
    WHERE circle_id = ${circleId}
      AND call_kind = ${callKind}
      AND ended_at IS NULL
    ORDER BY started_at DESC
    LIMIT 1
  `;
  const row = rows[0];
  if (!row?.meeting_id) return null;
  return {
    meetingId: row.meeting_id,
    participantCount: Number(row.participant_count ?? 0),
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
    }[]
  >`
    SELECT participant_count, call_kind, host_user_id, peer_user_id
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
  const maxParticipants = callKind === 'direct' ? 2 : callKind === 'circle_video' ? 8 : 5;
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
