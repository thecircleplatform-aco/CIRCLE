-- Run once on existing Neon DBs that already have voice_realtime_sessions (adds 1:1 DM call columns).
ALTER TABLE voice_realtime_sessions ADD COLUMN IF NOT EXISTS peer_user_id TEXT;
ALTER TABLE voice_realtime_sessions ADD COLUMN IF NOT EXISTS call_kind TEXT NOT NULL DEFAULT 'circle';
