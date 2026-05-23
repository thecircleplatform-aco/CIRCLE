-- Personal Notes ecosystem (owner-authored profile moments)
-- Run via db.js runMigrations() alters for SQLite; this file documents Postgres intent.

BEGIN;

ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS note_type TEXT NOT NULL DEFAULT 'text';
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS privacy TEXT NOT NULL DEFAULT 'public';
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS mood_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS media_json TEXT NOT NULL DEFAULT '[]';
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS location_json TEXT NOT NULL DEFAULT '{}';
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS is_archived BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS comments_enabled BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE user_notes ADD COLUMN IF NOT EXISTS scheduled_at TIMESTAMPTZ;

ALTER TABLE user_note_comments ADD COLUMN IF NOT EXISTS parent_id UUID REFERENCES user_note_comments(id) ON DELETE CASCADE;
ALTER TABLE user_note_comments ADD COLUMN IF NOT EXISTS is_pinned BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE IF NOT EXISTS user_note_reactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID NOT NULL REFERENCES user_notes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  emoji TEXT NOT NULL DEFAULT '❤️',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (note_id, user_id, emoji)
);

CREATE INDEX IF NOT EXISTS idx_user_note_reactions_note ON user_note_reactions (note_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_note_saves (
  note_id UUID NOT NULL REFERENCES user_notes(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (note_id, user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_note_saves_user ON user_note_saves (user_id, created_at DESC);

COMMIT;
