-- Circle core schema (Neon / PostgreSQL)
-- Run:
--   psql "$DATABASE_URL" -f server/migrations/002_circle_core.sql
--
-- Notes:
-- - Uses `pgcrypto` for `gen_random_uuid()` and `crypt()` (bcrypt) password hashing.
-- - `custom_id` uses the requested "BG format": BG + 6 digits (e.g., BG443141).
-- - Seeds the master admin user: admin@thecircleplatform.org (password hashed).

BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- Users
CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  custom_id TEXT NOT NULL UNIQUE,
  avatar_url TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  is_admin BOOLEAN NOT NULL DEFAULT FALSE,
  -- Required for admin login seed; not exposed publicly
  password_hash TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CONSTRAINT users_custom_id_bg_format CHECK (custom_id ~ '^BG[0-9]{6}$')
);

CREATE INDEX IF NOT EXISTS idx_users_custom_id ON users(custom_id);

-- Circles
CREATE TABLE IF NOT EXISTS circles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name TEXT NOT NULL,
  description TEXT,
  avatar_url TEXT,
  banner_url TEXT,
  created_by_admin_id UUID NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_circles_created_by ON circles(created_by_admin_id);

-- Private chats
CREATE TABLE IF NOT EXISTS private_chats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user1_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user2_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  last_message_at TIMESTAMPTZ,
  CONSTRAINT private_chats_ordered_pair CHECK (user1_id < user2_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_private_chats_user_pair ON private_chats(user1_id, user2_id);
CREATE INDEX IF NOT EXISTS idx_private_chats_last_message ON private_chats(last_message_at DESC NULLS LAST);

-- Voice rooms
CREATE TABLE IF NOT EXISTS voice_rooms (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  circle_id UUID NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
  host_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL CHECK (status IN ('active', 'ended')) DEFAULT 'active',
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

-- Only one active room per circle
CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_rooms_one_active_per_circle
  ON voice_rooms(circle_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS idx_voice_rooms_status_created
  ON voice_rooms(status, created_at DESC);

-- Seed master admin (idempotent)
INSERT INTO users (custom_id, avatar_url, name, email, is_admin, password_hash)
VALUES (
  'BG000001',
  NULL,
  'Circle Admin',
  'admin@thecircleplatform.org',
  TRUE,
  crypt('fRMEiN7L', gen_salt('bf'))
)
ON CONFLICT (email)
DO UPDATE SET
  is_admin = TRUE,
  name = EXCLUDED.name,
  custom_id = EXCLUDED.custom_id,
  password_hash = COALESCE(users.password_hash, EXCLUDED.password_hash);

COMMIT;

