import { neon } from '@neondatabase/serverless';

export type NeonSql = ReturnType<typeof neon>;

export function createNeon(sqlConnectionString: string): NeonSql {
  return neon(sqlConnectionString);
}

export async function insertSessionStart(
  sql: NeonSql,
  row: {
    meetingId: string;
    title: string | null;
    circleId: string | null;
    hostUserId: string;
  }
): Promise<void> {
  await sql`
    INSERT INTO voice_realtime_sessions (meeting_id, title, circle_id, host_user_id, started_at, ended_at, participant_count)
    VALUES (${row.meetingId}, ${row.title}, ${row.circleId}, ${row.hostUserId}, now(), NULL, 1)
  `;
}

export async function bumpJoinCount(sql: NeonSql, meetingId: string): Promise<void> {
  await sql`
    UPDATE voice_realtime_sessions
    SET participant_count = participant_count + 1
    WHERE meeting_id = ${meetingId} AND ended_at IS NULL
  `;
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
