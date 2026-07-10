/**
 * Minimal SQLite schema for Circle Studio sandbox (STUDIO_SANDBOX=1).
 * Avoids full runMigrations() which includes PostgreSQL-only DDL.
 */
const { applySandboxSeeds } = require('./sandboxSeeds');

function initStudioSandboxSchema(db) {
  const now = Date.now();
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Circle user',
      created_at INTEGER NOT NULL,
      email TEXT,
      password_hash TEXT,
      is_verified INTEGER NOT NULL DEFAULT 1,
      account_status TEXT NOT NULL DEFAULT 'active',
      creator_verified INTEGER NOT NULL DEFAULT 0,
      profile_completed INTEGER NOT NULL DEFAULT 1,
      onboarding_completed INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      last_read_at INTEGER,
      PRIMARY KEY (chat_id, user_id)
    );

    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS user_roles (
      user_id TEXT NOT NULL,
      role TEXT NOT NULL,
      PRIMARY KEY (user_id, role)
    );

    CREATE TABLE IF NOT EXISTS circles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      created_by_admin_id TEXT
    );

    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL DEFAULT '{}',
      updated_by TEXT,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS studio_contributors (
      user_id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Contributor',
      trust_tier TEXT NOT NULL DEFAULT 'fan',
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS studio_submissions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      changeset_json TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS studio_submission_events (
      id TEXT PRIMARY KEY,
      submission_id TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata_json TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS studio_workspaces (
      id TEXT PRIMARY KEY,
      owner_id TEXT NOT NULL,
      name TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS studio_proposals (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      title TEXT NOT NULL,
      summary TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      snapshot_json TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS studio_proposal_events (
      id TEXT PRIMARY KEY,
      proposal_id TEXT NOT NULL,
      action TEXT NOT NULL,
      metadata_json TEXT,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      sender_id TEXT,
      type TEXT NOT NULL DEFAULT 'text',
      text TEXT,
      status TEXT NOT NULL DEFAULT 'sent',
      created_at INTEGER NOT NULL,
      reply_to_message_id TEXT,
      ghost_public INTEGER NOT NULL DEFAULT 0,
      ghost_requester_id TEXT,
      deleted_at INTEGER,
      client_upload_id TEXT
    );

    CREATE INDEX IF NOT EXISTS idx_messages_chat_created ON messages (chat_id, created_at DESC);

    CREATE TABLE IF NOT EXISTS studio_component_submissions (
      id TEXT PRIMARY KEY,
      workspace_id TEXT,
      user_id TEXT NOT NULL,
      component_id TEXT NOT NULL,
      section TEXT NOT NULL,
      title TEXT NOT NULL,
      change_summary TEXT,
      status TEXT NOT NULL DEFAULT 'draft',
      original_json TEXT NOT NULL,
      modified_json TEXT NOT NULL,
      diff_json TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
  `);

  applySandboxSeeds(db, now);
}

module.exports = { initStudioSandboxSchema };
