-- Profile notes schema
-- Public notes on user profiles with image support and comments

BEGIN;

CREATE TABLE IF NOT EXISTS user_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  target_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  image_urls TEXT NOT NULL DEFAULT '[]',
  is_pinned BOOLEAN NOT NULL DEFAULT FALSE,
  moderation_state TEXT NOT NULL DEFAULT 'visible'
    CHECK (moderation_state IN ('visible','hidden','flagged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT no_self_notes CHECK (target_user_id <> author_user_id)
);

CREATE INDEX IF NOT EXISTS idx_user_notes_target_created
  ON user_notes (target_user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_notes_target_pinned
  ON user_notes (target_user_id, is_pinned DESC, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_user_notes_author
  ON user_notes (author_user_id, created_at DESC);

CREATE TABLE IF NOT EXISTS user_note_comments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  note_id UUID NOT NULL REFERENCES user_notes(id) ON DELETE CASCADE,
  author_user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  moderation_state TEXT NOT NULL DEFAULT 'visible'
    CHECK (moderation_state IN ('visible','hidden','flagged')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_note_comments_note_created
  ON user_note_comments (note_id, created_at DESC);

COMMIT;
