-- Optional: speeds up joinRoom lookup by circle_id (run once in Neon SQL editor if not already present).
CREATE INDEX IF NOT EXISTS idx_voice_realtime_sessions_circle_active
  ON voice_realtime_sessions (circle_id, call_kind)
  WHERE ended_at IS NULL;
