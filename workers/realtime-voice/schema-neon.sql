-- Run once against your Neon database (separate from Circle’s SQLite if you still use it server-side).
CREATE TABLE IF NOT EXISTS voice_realtime_sessions (
  meeting_id TEXT PRIMARY KEY,
  title TEXT,
  circle_id TEXT,
  host_user_id TEXT NOT NULL,
  peer_user_id TEXT,
  call_kind TEXT NOT NULL DEFAULT 'circle',
  started_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ,
  participant_count INT NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_voice_realtime_sessions_active
  ON voice_realtime_sessions (ended_at)
  WHERE ended_at IS NULL;
