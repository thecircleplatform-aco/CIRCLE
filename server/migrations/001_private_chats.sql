-- Private 1:1 chats (Neon / PostgreSQL)
-- Run once against your Neon database, e.g.:
--   psql "$DATABASE_URL" -f server/migrations/001_private_chats.sql
--
-- user1_id and user2_id are stored in sorted order (user1_id < user2_id)
-- so each unordered pair of users maps to exactly one row.

CREATE TABLE IF NOT EXISTS private_chats (
  chat_id TEXT PRIMARY KEY REFERENCES chats (id) ON DELETE CASCADE,
  user1_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  user2_id TEXT NOT NULL REFERENCES users (id) ON DELETE CASCADE,
  created_at BIGINT NOT NULL,
  updated_at BIGINT NOT NULL,
  CONSTRAINT private_chats_ordered_pair CHECK (user1_id < user2_id)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_private_chats_user_pair
  ON private_chats (user1_id, user2_id);

-- Copy existing DM rows from the legacy dm_chats table (if present).
INSERT INTO private_chats (chat_id, user1_id, user2_id, created_at, updated_at)
SELECT d.chat_id, d.user_a, d.user_b, d.created_at, d.created_at
FROM dm_chats d
WHERE NOT EXISTS (SELECT 1 FROM private_chats p WHERE p.chat_id = d.chat_id);
