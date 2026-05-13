const { Pool } = require('pg');
const { getServerEnv } = require('./envConfig');
const path = require('path');
const fs = require('fs');

let pool;
let sqliteDb = null;
let isSQLite = false;

/**
 * Convert SQLite-style `?` placeholders to PostgreSQL `$1, $2, ...`
 */
function toPgSql(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

/**
 * Convert PostgreSQL syntax to SQLite syntax
 */
function toSQLite(sql) {
  return sql
    .replace(/SERIAL PRIMARY KEY/g, 'INTEGER PRIMARY KEY AUTOINCREMENT')
    .replace(/SMALLINT/g, 'INTEGER')
    .replace(/BIGINT/g, 'INTEGER')
    .replace(/NOW\(\)/g, "(strftime('%s', 'now') * 1000)")
    .replace(/ON CONFLICT .*?DO UPDATE SET/gi, 'ON CONFLICT DO UPDATE SET')
    .replace(/ALTER TABLE .*?ADD COLUMN IF NOT EXISTS .*?/gi, (match) => {
      // SQLite doesn't support ADD COLUMN IF NOT EXISTS, we'll handle it differently
      return match.replace('IF NOT EXISTS', '');
    });
}

/**
 * Check if column exists in SQLite table
 */
function sqliteColumnExists(db, table, column) {
  const info = db.prepare(`PRAGMA table_info(${table})`).all();
  return info.some(col => col.name === column);
}

/**
 * Detect transient pg/network failures that typically recover if we retry once
 * (DNS blips, Neon cold-start socket resets, serverless idle disconnects).
 */
function isTransientPgError(err) {
  if (!err) return false;
  const code = String(err.code || '').toUpperCase();
  const msg = String(err.message || '').toLowerCase();
  if (code === 'ENOTFOUND' || code === 'EAI_AGAIN' || code === 'ECONNRESET' || code === 'ETIMEDOUT') return true;
  if (/connection terminated|connection timeout|socket hang up|timeout expired/.test(msg)) return true;
  return false;
}

/**
 * @param {string} sql
 * @param {unknown[]} [params]
 */
async function q(sql, params = []) {
  if (isSQLite && sqliteDb) {
    const sqliteSql = toSQLite(sql);
    // Handle INSERT/UPDATE/DELETE differently from SELECT
    const isSelect = sqliteSql.trim().toLowerCase().startsWith('select');
    const isInsert = sqliteSql.trim().toLowerCase().startsWith('insert');
    
    if (isSelect) {
      const stmt = sqliteDb.prepare(sqliteSql);
      const rows = stmt.all(...params);
      return { rows };
    } else {
      const stmt = sqliteDb.prepare(sqliteSql);
      const result = stmt.run(...params);
      return { 
        rows: [],
        rowCount: result.changes,
        lastID: result.lastInsertRowid
      };
    }
  }
  if (!pool) throw new Error('Database not initialized; call initDb() first');
  try {
    return await pool.query(toPgSql(sql), params);
  } catch (e) {
    if (isTransientPgError(e)) {
      // One short backoff retry — recovers from Neon DNS/socket blips without 500-ing callers.
      await new Promise((r) => setTimeout(r, 500));
      return pool.query(toPgSql(sql), params);
    }
    throw e;
  }
}

async function one(sql, params = []) {
  const r = await q(sql, params);
  return r.rows[0] ?? null;
}

async function runSQLiteMigrations() {
  // Create data directory if it doesn't exist
  const dataDir = path.join(__dirname, 'data');
  if (!fs.existsSync(dataDir)) {
    fs.mkdirSync(dataDir, { recursive: true });
  }

  const dbPath = path.join(dataDir, 'circle.sqlite');
  const Database = require('better-sqlite3');
  sqliteDb = new Database(dbPath);
  
  // Enable WAL mode for better concurrency
  sqliteDb.pragma('journal_mode = WAL');
  
  // Create tables
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Circle user',
      created_at INTEGER NOT NULL,
      circle_id TEXT UNIQUE,
      email TEXT UNIQUE,
      password_hash TEXT,
      mobile_fingerprint TEXT,
      is_verified INTEGER NOT NULL DEFAULT 0,
      email_verify_token TEXT,
      email_verify_expires INTEGER,
      translation_lang TEXT NOT NULL DEFAULT 'en',
      auto_translate_enabled INTEGER NOT NULL DEFAULT 1,
      account_status TEXT NOT NULL DEFAULT 'active',
      onboarding_completed INTEGER NOT NULL DEFAULT 0,
      profile_completed INTEGER NOT NULL DEFAULT 1,
      avatar_url TEXT,
      bio TEXT,
      gender TEXT NOT NULL DEFAULT 'other',
      who_can_message TEXT NOT NULL DEFAULT 'everyone',
      who_can_invite TEXT NOT NULL DEFAULT 'everyone',
      profile_visibility TEXT NOT NULL DEFAULT 'everyone',
      read_receipts INTEGER NOT NULL DEFAULT 1,
      notify_messages INTEGER NOT NULL DEFAULT 1,
      notify_circle_activity INTEGER NOT NULL DEFAULT 1,
      notify_voice_reminders INTEGER NOT NULL DEFAULT 1,
      notify_mentions INTEGER NOT NULL DEFAULT 1,
      notify_email INTEGER NOT NULL DEFAULT 1,
      creator_verified INTEGER NOT NULL DEFAULT 0,
      password_reset_token TEXT,
      password_reset_expires INTEGER
    )
  `);
  
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_users_circle_id ON users (circle_id) WHERE circle_id IS NOT NULL`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_users_email ON users (email) WHERE email IS NOT NULL`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_users_mobile_fingerprint ON users (mobile_fingerprint) WHERE mobile_fingerprint IS NOT NULL`);
  
  // Add missing columns for older SQLite databases
  const columns = [
    ['mobile_fingerprint', 'TEXT'],
    ['translation_lang', 'TEXT DEFAULT "en"'],
    ['auto_translate_enabled', 'INTEGER DEFAULT 1'],
    ['account_status', 'TEXT DEFAULT "active"'],
    ['onboarding_completed', 'INTEGER DEFAULT 0'],
    ['profile_completed', 'INTEGER DEFAULT 1'],
    ['avatar_url', 'TEXT'],
    ['bio', 'TEXT'],
    ['gender', 'TEXT DEFAULT "other"'],
    ['who_can_message', 'TEXT DEFAULT "everyone"'],
    ['who_can_invite', 'TEXT DEFAULT "everyone"'],
    ['profile_visibility', 'TEXT DEFAULT "everyone"'],
    ['read_receipts', 'INTEGER DEFAULT 1'],
    ['notify_messages', 'INTEGER DEFAULT 1'],
    ['notify_circle_activity', 'INTEGER DEFAULT 1'],
    ['notify_voice_reminders', 'INTEGER DEFAULT 1'],
    ['notify_mentions', 'INTEGER DEFAULT 1'],
    ['notify_email', 'INTEGER DEFAULT 1'],
    ['creator_verified', 'INTEGER DEFAULT 0'],
    ['password_reset_token', 'TEXT'],
    ['password_reset_expires', 'INTEGER'],
  ];
  
  for (const [col, type] of columns) {
    if (!sqliteColumnExists(sqliteDb, 'users', col)) {
      sqliteDb.exec(`ALTER TABLE users ADD COLUMN ${col} ${type}`);
    }
  }
  
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS creator_studio_applications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending',
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      portfolio_url TEXT,
      motivation TEXT NOT NULL,
      experience TEXT,
      review_note TEXT,
      reviewed_by TEXT,
      reviewed_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  const creatorStudioColumns = [
    ['onboarding_step', 'INTEGER NOT NULL DEFAULT 1'],
    ['application_payload_json', `TEXT NOT NULL DEFAULT '{}'`],
    ['branding_logo_url', 'TEXT'],
    ['branding_banner_url', 'TEXT'],
    ['pitch_deck_url', 'TEXT'],
    ['planned_circle_name', 'TEXT'],
    ['planned_circle_niche', 'TEXT'],
    ['planned_member_range', 'TEXT'],
    ['expected_admin_count', 'INTEGER NOT NULL DEFAULT 1'],
    ['revenue_models_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['ad_revenue_preference', 'TEXT'],
    ['submitted_at', 'INTEGER'],
    ['status_timeline_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['circle_type', 'TEXT'],
    ['org_stage', 'TEXT'],
    ['moderation_style', 'TEXT'],
    ['target_member_range', 'TEXT'],
    ['verification_score_hint', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [col, type] of creatorStudioColumns) {
    if (!sqliteColumnExists(sqliteDb, 'creator_studio_applications', col)) {
      sqliteDb.exec(`ALTER TABLE creator_studio_applications ADD COLUMN ${col} ${type}`);
    }
  }
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_creator_studio_apps_status ON creator_studio_applications (status, created_at DESC)`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_creator_studio_apps_updated ON creator_studio_applications (updated_at DESC)`);

  // Create other tables needed for basic functionality
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT,
      created_at INTEGER NOT NULL,
      is_group INTEGER NOT NULL DEFAULT 0,
      avatar_url TEXT,
      created_by TEXT,
      welcome_message TEXT
    )
  `);
  
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL,
      sender_id TEXT,
      text TEXT,
      created_at INTEGER NOT NULL,
      reply_to TEXT,
      client_generated_id TEXT,
      deleted_at INTEGER,
      edited_at INTEGER,
      FOREIGN KEY (chat_id) REFERENCES chats(id)
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_messages_chat_id ON messages (chat_id)`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_messages_created_at ON messages (created_at)`);
  
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      last_read_at INTEGER,
      PRIMARY KEY (chat_id, user_id)
    )
  `);
  
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS circles (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      invite_code TEXT UNIQUE,
      created_by TEXT,
      created_at INTEGER NOT NULL,
      is_active INTEGER NOT NULL DEFAULT 1
    )
  `);
  
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS circle_members (
      circle_id TEXT NOT NULL,
      user_id TEXT NOT NULL,
      joined_at INTEGER NOT NULL,
      role TEXT DEFAULT 'member',
      PRIMARY KEY (circle_id, user_id)
    )
  `);
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS circle_reviews (
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_circle_reviews_circle_created ON circle_reviews (circle_id, created_at DESC)`);
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS user_profile_reviews (
      id TEXT PRIMARY KEY,
      target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL,
      body TEXT NOT NULL,
      moderation_state TEXT NOT NULL DEFAULT 'visible',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  sqliteDb.exec(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profile_reviews_unique_pair ON user_profile_reviews (target_user_id, reviewer_user_id)`
  );
  sqliteDb.exec(
    `CREATE INDEX IF NOT EXISTS idx_user_profile_reviews_target_created ON user_profile_reviews (target_user_id, created_at DESC)`
  );
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS user_notes (
      id TEXT PRIMARY KEY,
      target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      image_urls TEXT NOT NULL DEFAULT '[]',
      is_pinned INTEGER NOT NULL DEFAULT 0,
      moderation_state TEXT NOT NULL DEFAULT 'visible',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_user_notes_target_created ON user_notes (target_user_id, created_at DESC)`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_user_notes_target_pinned ON user_notes (target_user_id, is_pinned DESC, created_at DESC)`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_user_notes_author ON user_notes (author_user_id, created_at DESC)`);
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS user_note_comments (
      id TEXT PRIMARY KEY,
      note_id TEXT NOT NULL REFERENCES user_notes(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      moderation_state TEXT NOT NULL DEFAULT 'visible',
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_user_note_comments_note_created ON user_note_comments (note_id, created_at DESC)`);
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS circle_comments (
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at INTEGER NOT NULL
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_circle_comments_circle_created ON circle_comments (circle_id, created_at DESC)`);
  
  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      device_info TEXT
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_user_id ON sessions (user_id)`);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_sessions_token ON sessions (token)`);

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      token_hash TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id)`);

  sqliteDb.exec(`
    CREATE TABLE IF NOT EXISTS qr_login_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      expires_at INTEGER NOT NULL,
      consumed_at INTEGER,
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
    )
  `);
  sqliteDb.exec(`CREATE INDEX IF NOT EXISTS idx_qr_login_challenges_user ON qr_login_challenges(user_id)`);

  console.log('[sqlite] Database initialized at', dbPath);
}

async function many(sql, params = []) {
  const r = await q(sql, params);
  return r.rows;
}

async function runMigrations() {
  await q(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      display_name TEXT NOT NULL DEFAULT 'Circle user',
      created_at BIGINT NOT NULL,
      circle_id TEXT,
      email TEXT,
      password_hash TEXT,
      mobile_fingerprint TEXT,
      is_verified SMALLINT NOT NULL DEFAULT 0,
      email_verify_token TEXT,
      email_verify_expires BIGINT
    )
  `);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS mobile_fingerprint TEXT`);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_users_circle_id ON users (circle_id) WHERE circle_id IS NOT NULL`
  );
  await q(`CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email ON users (email) WHERE email IS NOT NULL`);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_users_mobile_fingerprint ON users (mobile_fingerprint) WHERE mobile_fingerprint IS NOT NULL`
  );
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS translation_lang TEXT NOT NULL DEFAULT 'en'`);
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS auto_translate_enabled SMALLINT NOT NULL DEFAULT 1`
  );
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS account_status TEXT NOT NULL DEFAULT 'active'`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS onboarding_completed SMALLINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_completed SMALLINT NOT NULL DEFAULT 1`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS avatar_url TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS bio TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS gender TEXT NOT NULL DEFAULT 'other'`);
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS who_can_message TEXT NOT NULL DEFAULT 'everyone'`
  );
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS who_can_invite TEXT NOT NULL DEFAULT 'everyone'`
  );
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_visibility TEXT NOT NULL DEFAULT 'everyone'`
  );
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS read_receipts SMALLINT NOT NULL DEFAULT 1`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_messages SMALLINT NOT NULL DEFAULT 1`);
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_circle_activity SMALLINT NOT NULL DEFAULT 1`
  );
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_voice_reminders SMALLINT NOT NULL DEFAULT 1`
  );
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_mentions SMALLINT NOT NULL DEFAULT 1`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS notify_email SMALLINT NOT NULL DEFAULT 1`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_token TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS password_reset_expires BIGINT`);
  await q(`
    UPDATE users
    SET profile_completed = CASE
      WHEN (email IS NULL OR email = '' OR password_hash IS NULL OR password_hash = '' OR circle_id IS NULL OR circle_id = '') THEN 0
      ELSE 1
    END
    WHERE profile_completed IS NULL OR profile_completed NOT IN (0,1)
  `);
  await q(`
    UPDATE users
    SET account_status = CASE
      WHEN profile_completed = 0 THEN 'pending_completion'
      WHEN account_status IN ('legacy_guest', 'pending_completion', 'active') THEN account_status
      ELSE 'active'
    END
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS chats (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL DEFAULT 'Circle',
      created_at BIGINT NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS chat_members (
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at BIGINT NOT NULL,
      PRIMARY KEY (chat_id, user_id)
    )
  `);
  await q(`ALTER TABLE chat_members ADD COLUMN IF NOT EXISTS last_read_at BIGINT NOT NULL DEFAULT 0`);
  await q(
    `UPDATE chat_members SET last_read_at = joined_at WHERE last_read_at = 0 OR last_read_at IS NULL`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS messages (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      sender_id TEXT NOT NULL REFERENCES users(id),
      type TEXT NOT NULL CHECK (type IN ('text', 'image', 'voice', 'video')),
      text TEXT,
      media_url TEXT,
      thumbnail_url TEXT,
      duration_ms BIGINT,
      mime_type TEXT,
      width INTEGER,
      height INTEGER,
      inline_audio_base64 TEXT,
      voice_transcript TEXT,
      client_upload_id TEXT,
      status TEXT NOT NULL DEFAULT 'sent',
      created_at BIGINT NOT NULL,
      reply_to_message_id TEXT,
      reply_to_snapshot TEXT,
      deleted_at BIGINT
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_messages_chat_created ON messages (chat_id, created_at DESC)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_messages_sender_created ON messages (sender_id, created_at DESC)`
  );
  await q(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_messages_client_upload
      ON messages (chat_id, client_upload_id)
      WHERE client_upload_id IS NOT NULL
  `);
  await q(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS voice_transcript TEXT`);
  await q(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS ghost_requester_id TEXT`);
  await q(
    `ALTER TABLE messages ADD COLUMN IF NOT EXISTS ghost_public SMALLINT NOT NULL DEFAULT 0`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS chat_polls (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      message_id TEXT NOT NULL UNIQUE REFERENCES messages(id) ON DELETE CASCADE,
      creator_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      question TEXT NOT NULL,
      is_closed SMALLINT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_chat_polls_chat_created ON chat_polls (chat_id, created_at DESC)`);
  await q(`
    CREATE TABLE IF NOT EXISTS chat_poll_options (
      id TEXT PRIMARY KEY,
      poll_id TEXT NOT NULL REFERENCES chat_polls(id) ON DELETE CASCADE,
      option_text TEXT NOT NULL,
      sort_order INTEGER NOT NULL
    )
  `);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_poll_options_order ON chat_poll_options (poll_id, sort_order)`
  );
  await q(`
    CREATE TABLE IF NOT EXISTS chat_poll_votes (
      poll_id TEXT NOT NULL REFERENCES chat_polls(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      option_id TEXT NOT NULL REFERENCES chat_poll_options(id) ON DELETE CASCADE,
      voted_at BIGINT NOT NULL,
      PRIMARY KEY (poll_id, user_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_chat_poll_votes_poll ON chat_poll_votes (poll_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS refresh_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL,
      expires_at BIGINT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS qr_login_challenges (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      expires_at BIGINT NOT NULL,
      consumed_at BIGINT
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_qr_login_challenges_user ON qr_login_challenges(user_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS circles (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      chat_id TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE,
      sort_order INTEGER NOT NULL DEFAULT 1000,
      icon_url TEXT,
      banner_url TEXT,
      rules_text TEXT,
      member_count BIGINT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`ALTER TABLE circles ADD COLUMN IF NOT EXISTS sort_order INTEGER NOT NULL DEFAULT 1000`);
  await q(`CREATE INDEX IF NOT EXISTS idx_circles_chat ON circles (chat_id)`);
  await q(`
    CREATE TABLE IF NOT EXISTS circle_reviews (
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_circle_reviews_circle_created
      ON circle_reviews (circle_id, created_at DESC)`
  );
  await q(`
    CREATE TABLE IF NOT EXISTS user_profile_reviews (
      id TEXT PRIMARY KEY,
      target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      body TEXT NOT NULL,
      moderation_state TEXT NOT NULL DEFAULT 'visible'
        CHECK (moderation_state IN ('visible','hidden','flagged')),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      CHECK (target_user_id <> reviewer_user_id)
    )
  `);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_user_profile_reviews_unique_pair
      ON user_profile_reviews (target_user_id, reviewer_user_id)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_user_profile_reviews_target_created
      ON user_profile_reviews (target_user_id, created_at DESC)`
  );
  await q(`
    CREATE TABLE IF NOT EXISTS user_notes (
      id TEXT PRIMARY KEY,
      target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      image_urls TEXT NOT NULL DEFAULT '[]',
      is_pinned SMALLINT NOT NULL DEFAULT 0,
      moderation_state TEXT NOT NULL DEFAULT 'visible'
        CHECK (moderation_state IN ('visible','hidden','flagged')),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_notes_target_created ON user_notes (target_user_id, created_at DESC)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_notes_target_pinned ON user_notes (target_user_id, is_pinned DESC, created_at DESC)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_notes_author ON user_notes (author_user_id, created_at DESC)`);
  await q(`
    CREATE TABLE IF NOT EXISTS user_note_comments (
      id TEXT PRIMARY KEY,
      note_id TEXT NOT NULL REFERENCES user_notes(id) ON DELETE CASCADE,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      moderation_state TEXT NOT NULL DEFAULT 'visible'
        CHECK (moderation_state IN ('visible','hidden','flagged')),
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_note_comments_note_created ON user_note_comments (note_id, created_at DESC)`);
  await q(`
    CREATE TABLE IF NOT EXISTS circle_comments (
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_circle_comments_circle_created
      ON circle_comments (circle_id, created_at DESC)`
  );
  await q(`
    CREATE TABLE IF NOT EXISTS circle_admin_bindings (
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      badge_label TEXT NOT NULL DEFAULT 'Circle Admin',
      granted_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (circle_id, user_id)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_circle_admin_bindings_circle
      ON circle_admin_bindings (circle_id, created_at DESC)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_circle_admin_bindings_user
      ON circle_admin_bindings (user_id, created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS voice_rooms (
      id TEXT PRIMARY KEY,
      circle_id TEXT NOT NULL REFERENCES circles(id) ON DELETE CASCADE,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      host_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      started_at BIGINT NOT NULL,
      ended_at BIGINT
    )
  `);
  /** `kind` distinguishes audio-only Voice rooms ('voice') from camera-enabled Video rooms ('video'). */
  await q(`ALTER TABLE voice_rooms ADD COLUMN IF NOT EXISTS kind TEXT NOT NULL DEFAULT 'voice'`);
  await q(`UPDATE voice_rooms SET kind = 'voice' WHERE kind IS NULL`);
  /** Old single-circle uniqueness blocks Video starting alongside Voice — drop and re-add per (circle_id, kind). */
  await q(`DROP INDEX IF EXISTS idx_voice_rooms_one_active_per_circle`);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_rooms_one_active_per_circle_kind
      ON voice_rooms(circle_id, kind)
      WHERE ended_at IS NULL`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_voice_rooms_active_started
      ON voice_rooms(started_at DESC)
      WHERE ended_at IS NULL`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_voice_rooms_active_kind
      ON voice_rooms(kind, started_at DESC)
      WHERE ended_at IS NULL`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS voice_room_participants (
      id TEXT PRIMARY KEY,
      room_id TEXT NOT NULL REFERENCES voice_rooms(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      joined_at BIGINT NOT NULL,
      left_at BIGINT
    )
  `);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_room_one_active_participant
      ON voice_room_participants(room_id, user_id)
      WHERE left_at IS NULL`
  );

  /** Cloudflare RealtimeKit Worker (`workers/realtime-voice`) — SFU session bookkeeping; same Neon DB as API. */
  await q(`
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
    )
  `);
  await q(`
    CREATE INDEX IF NOT EXISTS idx_voice_realtime_sessions_active
      ON voice_realtime_sessions (ended_at)
      WHERE ended_at IS NULL
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS dm_chats (
      chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
      user_a TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user_b TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      CHECK (user_a < user_b)
    )
  `);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_dm_chats_pair ON dm_chats (user_a, user_b)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS private_chats (
      chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
      user1_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      user2_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      CHECK (user1_id < user2_id)
    )
  `);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_private_chats_user_pair ON private_chats (user1_id, user2_id)`
  );
  await q(`
    CREATE TABLE IF NOT EXISTS support_threads (
      chat_id TEXT PRIMARY KEY REFERENCES chats(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_support_threads_updated
      ON support_threads (updated_at DESC)`
  );
  await q(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS authored_by_user_id TEXT REFERENCES users(id) ON DELETE SET NULL`);
  await q(
    `ALTER TABLE messages ADD COLUMN IF NOT EXISTS sender_kind TEXT NOT NULL DEFAULT 'member'
      CHECK (sender_kind IN ('member', 'support', 'system'))`
  );
  await q(`
    INSERT INTO private_chats (chat_id, user1_id, user2_id, created_at, updated_at)
    SELECT d.chat_id, d.user_a, d.user_b, d.created_at, d.created_at
    FROM dm_chats d
    WHERE NOT EXISTS (SELECT 1 FROM private_chats p WHERE p.chat_id = d.chat_id)
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS feed_posts (
      id TEXT PRIMARY KEY,
      author_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      subtitle TEXT,
      kind TEXT NOT NULL CHECK (kind IN ('post', 'video')),
      media_url TEXT,
      circle_slug TEXT NOT NULL DEFAULT 'general',
      trend_score DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      relevance_score DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      social_proof_score DOUBLE PRECISION NOT NULL DEFAULT 0.4,
      following_score DOUBLE PRECISION NOT NULL DEFAULT 0.4,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_feed_posts_created ON feed_posts (created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS notifications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      title TEXT NOT NULL,
      body TEXT,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      is_read SMALLINT NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications (user_id, created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS push_device_tokens (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expo_push_token TEXT NOT NULL,
      platform TEXT,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_push_device_tokens_expo ON push_device_tokens (expo_push_token)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_push_device_tokens_user ON push_device_tokens (user_id, updated_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS moderation_reports (
      id TEXT PRIMARY KEY,
      reporter_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_type TEXT NOT NULL CHECK (target_type IN ('user', 'message', 'post')),
      target_id TEXT NOT NULL,
      reason TEXT NOT NULL,
      details TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_moderation_reports_status_created ON moderation_reports (status, created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS analytics_events (
      id TEXT PRIMARY KEY,
      user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      event_name TEXT NOT NULL,
      event_payload TEXT,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_analytics_events_created ON analytics_events (created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS blocked_users (
      blocker_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (blocker_user_id, blocked_user_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_blocked_users_blocked_user ON blocked_users (blocked_user_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS saved_drops (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES feed_posts(id) ON DELETE CASCADE,
      saved_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, post_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_saved_drops_saved_at ON saved_drops (saved_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS posts (
      id TEXT PRIMARY KEY,
      author_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      circle_id TEXT REFERENCES circles(id) ON DELETE SET NULL,
      visibility TEXT NOT NULL DEFAULT 'circle' CHECK (visibility IN ('circle', 'public')),
      text TEXT NOT NULL,
      original_text TEXT NOT NULL,
      image_url TEXT,
      language_code TEXT NOT NULL DEFAULT 'en',
      translated_cache TEXT,
      moderation_state TEXT NOT NULL DEFAULT 'ok' CHECK (moderation_state IN ('ok', 'review', 'blocked')),
      visibility_score DOUBLE PRECISION NOT NULL DEFAULT 1.0,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_posts_created ON posts (created_at DESC)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_posts_circle_created ON posts (circle_id, created_at DESC)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_posts_author_created ON posts (author_user_id, created_at DESC)`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_url TEXT`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS post_type TEXT NOT NULL DEFAULT 'text'`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS payload_json TEXT NOT NULL DEFAULT '{}'`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS detected_topics_json TEXT NOT NULL DEFAULT '[]'`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS reach_state TEXT NOT NULL DEFAULT 'normal'`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS view_count BIGINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS ai_risk_score DOUBLE PRECISION NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS video_duration_ms INTEGER`);
  await q(`ALTER TABLE posts ADD COLUMN IF NOT EXISTS updated_at BIGINT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS posting_muted_until BIGINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS creator_verified SMALLINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_banner_url TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_accent TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_location TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_languages TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_interests TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_purpose TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_occupation TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_relationship TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_website TEXT`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS country TEXT`);
  await q(
    `ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_privacy_json TEXT NOT NULL DEFAULT '{}'`
  );
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS last_profile_active_at BIGINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_security_scan_at BIGINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_security_scan_note TEXT NOT NULL DEFAULT ''`);
  await q(`ALTER TABLE moderation_reports ADD COLUMN IF NOT EXISTS reason_code TEXT`);
  await q(`
    CREATE TABLE IF NOT EXISTS creator_studio_applications (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
      full_name TEXT NOT NULL,
      email TEXT NOT NULL,
      portfolio_url TEXT,
      motivation TEXT NOT NULL,
      experience TEXT,
      review_note TEXT,
      reviewed_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      reviewed_at BIGINT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_creator_studio_applications_status_created
      ON creator_studio_applications (status, created_at DESC)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_creator_studio_applications_updated
      ON creator_studio_applications (updated_at DESC)`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS onboarding_step INTEGER NOT NULL DEFAULT 1`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS application_payload_json TEXT NOT NULL DEFAULT '{}'`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS branding_logo_url TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS branding_banner_url TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS pitch_deck_url TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS planned_circle_name TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS planned_circle_niche TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS planned_member_range TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS expected_admin_count INTEGER NOT NULL DEFAULT 1`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS revenue_models_json TEXT NOT NULL DEFAULT '[]'`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS ad_revenue_preference TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS submitted_at BIGINT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS status_timeline_json TEXT NOT NULL DEFAULT '[]'`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS circle_type TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS org_stage TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS moderation_style TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS target_member_range TEXT`
  );
  await q(
    `ALTER TABLE creator_studio_applications ADD COLUMN IF NOT EXISTS verification_score_hint INTEGER NOT NULL DEFAULT 0`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS dm_chat_member_prefs (
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      auto_delete_sec INTEGER NOT NULL DEFAULT 0,
      disable_sharing SMALLINT NOT NULL DEFAULT 0,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY (chat_id, user_id)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_dm_chat_member_prefs_user ON dm_chat_member_prefs (user_id)`
  );
  await q(
    `ALTER TABLE dm_chat_member_prefs ADD COLUMN IF NOT EXISTS hidden_from_list SMALLINT NOT NULL DEFAULT 0`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS user_call_prefs (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      incoming_policy TEXT NOT NULL DEFAULT 'everyone'
        CHECK (incoming_policy IN ('everyone', 'circles_only', 'nobody')),
      low_data SMALLINT NOT NULL DEFAULT 0,
      auto_speaker SMALLINT NOT NULL DEFAULT 0,
      camera_default_on SMALLINT NOT NULL DEFAULT 1,
      save_call_history SMALLINT NOT NULL DEFAULT 1,
      updated_at BIGINT NOT NULL
    )
  `);

  await q(`ALTER TABLE private_chats ADD COLUMN IF NOT EXISTS is_secret SMALLINT NOT NULL DEFAULT 0`);
  await q(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS no_forward SMALLINT NOT NULL DEFAULT 0`);

  await q(`
    CREATE TABLE IF NOT EXISTS dm_gifts (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      emoji TEXT NOT NULL DEFAULT '🎁',
      note TEXT,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_dm_gifts_chat_created ON dm_gifts (chat_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS user_groups (
      id TEXT PRIMARY KEY,
      chat_id TEXT NOT NULL UNIQUE REFERENCES chats(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      creator_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_groups_chat ON user_groups (chat_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS drop_poll_votes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      option_id TEXT NOT NULL,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, post_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_drop_poll_votes_post ON drop_poll_votes (post_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS drop_views (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      seen_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, post_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_drop_views_post ON drop_views (post_id)`);

  await q(`
    CREATE TABLE IF NOT EXISTS user_warnings (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      message TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_warnings_user ON user_warnings (user_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS drops_ai_review_queue (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      score DOUBLE PRECISION NOT NULL DEFAULT 0,
      payload_json TEXT,
      status TEXT NOT NULL DEFAULT 'pending',
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_drops_ai_review_status ON drops_ai_review_queue (status, created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS trending_overrides (
      post_id TEXT PRIMARY KEY REFERENCES posts(id) ON DELETE CASCADE,
      action TEXT NOT NULL CHECK (action IN ('blocked', 'featured')),
      updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at BIGINT NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS likes (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, post_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_likes_post_created ON likes (post_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS replies (
      id TEXT PRIMARY KEY,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`ALTER TABLE replies ADD COLUMN IF NOT EXISTS image_url TEXT`);
  await q(`CREATE INDEX IF NOT EXISTS idx_replies_post_created ON replies (post_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS saved_posts (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
      saved_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, post_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_saved_posts_saved_at ON saved_posts (saved_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS user_interests (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      topic TEXT NOT NULL,
      weight DOUBLE PRECISION NOT NULL DEFAULT 0.5,
      updated_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, topic)
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS feed_signals (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      post_id TEXT REFERENCES posts(id) ON DELETE CASCADE,
      signal_type TEXT NOT NULL CHECK (signal_type IN ('view', 'like', 'reply', 'save', 'skip', 'open_circle', 'redrop')),
      signal_value DOUBLE PRECISION NOT NULL DEFAULT 1.0,
      meta TEXT,
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_feed_signals_user_created ON feed_signals (user_id, created_at DESC)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_feed_signals_post_created ON feed_signals (post_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS follows (
      follower_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      target_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (follower_user_id, target_user_id),
      CHECK (follower_user_id <> target_user_id)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_follows_target ON follows (target_user_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS user_roles (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK (role IN ('admin', 'superadmin')),
      granted_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      granted_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, role)
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles (role, granted_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS admin_audit_logs (
      id TEXT PRIMARY KEY,
      actor_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      action TEXT NOT NULL,
      target_type TEXT NOT NULL,
      target_id TEXT,
      metadata_json TEXT,
      trace_id TEXT,
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_admin_audit_logs_created ON admin_audit_logs (created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS app_config (
      key TEXT PRIMARY KEY,
      value_json TEXT NOT NULL,
      updated_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at BIGINT NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS cms_blog_posts (
      slug TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      published_at BIGINT NOT NULL,
      updated_at BIGINT,
      category TEXT NOT NULL,
      excerpt TEXT NOT NULL,
      featured SMALLINT NOT NULL DEFAULT 0,
      dek TEXT,
      body_json TEXT NOT NULL DEFAULT '[]',
      body_html TEXT NOT NULL DEFAULT '',
      cover_image_url TEXT
    )
  `);
  await q(`ALTER TABLE cms_blog_posts ADD COLUMN IF NOT EXISTS body_html TEXT NOT NULL DEFAULT ''`);
  await q(`ALTER TABLE cms_blog_posts ADD COLUMN IF NOT EXISTS cover_image_url TEXT`);
  await q(
    `ALTER TABLE cms_blog_posts ADD COLUMN IF NOT EXISTS app_whats_new SMALLINT NOT NULL DEFAULT 0`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS cms_installments (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      description TEXT NOT NULL,
      months INTEGER NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS cms_help_articles (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      answer TEXT NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS cms_shop_categories (
      id TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      icon TEXT NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS cms_shop_products (
      id TEXT PRIMARY KEY,
      title TEXT NOT NULL,
      category_id TEXT NOT NULL,
      image_seed TEXT,
      image_urls_json TEXT NOT NULL DEFAULT '[]',
      price_lkr BIGINT NOT NULL DEFAULT 0,
      old_price_lkr BIGINT NOT NULL DEFAULT 0,
      rating DOUBLE PRECISION NOT NULL DEFAULT 0,
      reviews INTEGER NOT NULL DEFAULT 0,
      sold_text TEXT NOT NULL DEFAULT '0 sold',
      free_delivery SMALLINT NOT NULL DEFAULT 1,
      is_active SMALLINT NOT NULL DEFAULT 1
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS shop_orders (
      id TEXT PRIMARY KEY,
      product_id TEXT NOT NULL,
      buyer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      amount_lkr BIGINT NOT NULL,
      currency TEXT NOT NULL DEFAULT 'LKR',
      payment_method TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      provider TEXT,
      provider_ref TEXT,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at BIGINT NOT NULL,
      updated_at BIGINT
    )
  `);
  await q(`ALTER TABLE shop_orders ADD COLUMN IF NOT EXISTS updated_at BIGINT`);
  await q(`CREATE INDEX IF NOT EXISTS idx_shop_orders_buyer_created ON shop_orders (buyer_user_id, created_at DESC)`);
  await q(`CREATE INDEX IF NOT EXISTS idx_shop_orders_provider_ref ON shop_orders (provider_ref)`);

  await q(`
    CREATE TABLE IF NOT EXISTS feature_licenses (
      id TEXT PRIMARY KEY,
      buyer_user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      license_key_hash TEXT NOT NULL,
      features_json TEXT NOT NULL DEFAULT '[]',
      package_id TEXT,
      amount_lkr BIGINT NOT NULL DEFAULT 0,
      currency TEXT NOT NULL DEFAULT 'LKR',
      created_at BIGINT NOT NULL
    )
  `);
  await q(`CREATE INDEX IF NOT EXISTS idx_feature_licenses_buyer_created ON feature_licenses (buyer_user_id, created_at DESC)`);

  await q(`
    CREATE TABLE IF NOT EXISTS user_admin_flags (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reason TEXT NOT NULL DEFAULT '',
      created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
      created_at BIGINT NOT NULL,
      cleared_at BIGINT
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_user_admin_flags_active ON user_admin_flags (user_id) WHERE cleared_at IS NULL`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS user_device_observations (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      observed_at BIGINT NOT NULL,
      client_platform TEXT NOT NULL DEFAULT 'unknown',
      device_class TEXT NOT NULL DEFAULT 'unknown',
      locale_or_lang TEXT,
      country_hint TEXT,
      fingerprint_hash TEXT,
      app_version TEXT,
      meta_json TEXT NOT NULL DEFAULT '{}'
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_user_device_obs_user_time ON user_device_observations (user_id, observed_at DESC)`
  );

  await q(`
    INSERT INTO app_config (key, value_json, updated_by, updated_at)
    VALUES ('ops.maintenance', '{"enabled":false,"message":"Scheduled maintenance."}', NULL, ?)
    ON CONFLICT (key) DO NOTHING
  `, [Date.now()]);

  await q(`
    INSERT INTO app_config (key, value_json, updated_by, updated_at)
    VALUES ('ops.featureFlags', '{}', NULL, ?)
    ON CONFLICT (key) DO NOTHING
  `, [Date.now()]);

  await q(
    `
    INSERT INTO app_config (key, value_json, updated_by, updated_at)
    VALUES (
      'drops.limits',
      '{"maxVideoSec":60,"maxImagesPerPost":8,"postCooldownSec":5,"trendingWindowHours":24,"moderationSensitivity":0.5}',
      NULL,
      ?
    )
    ON CONFLICT (key) DO NOTHING
  `,
    [Date.now()]
  );

  await q(
    `
    INSERT INTO app_config (key, value_json, updated_by, updated_at)
    VALUES ('drops.trendingBlocklist', '[]', NULL, ?)
    ON CONFLICT (key) DO NOTHING
  `,
    [Date.now()]
  );

  await q(
    `
    INSERT INTO app_config (key, value_json, updated_by, updated_at)
    VALUES (
      'commerce.payment',
      '{"currency":"LKR","defaultMethod":"free","methods":{"free":{"enabled":true},"manual_lk":{"enabled":true,"label":"Sri Lanka manual transfer"},"payhere":{"enabled":false,"merchantId":"","sandbox":true}}}',
      NULL,
      ?
    )
    ON CONFLICT (key) DO NOTHING
  `,
    [Date.now()]
  );

  const defaultAiMd = `# Circle — AI Support knowledge (ai.md)

Edit this in **Admin → AI agents → AI Support knowledge**. It is sent to DeepSeek (text) and Gemini (images) with each support reply.

## Tabs
- **Drops** — short posts and media; saves, replies, likes.
- **Explore** — discover people and circles.
- **Chats** — direct messages and circle threads; translation from message settings.
- **Rooms** — voice rooms and live presence.
- **You** — profile, settings, Admin Contact (live support + AI Support), account center.

## Support
- **Human**: Admin Contact → Circle Support Admin → Start Live Chat.
- **AI**: Admin Contact → AI Support — uses server **DEEPSEEK_API_KEY** (text) and **GEMINI_API_KEY** (photos); includes the user profile from the database for personalization.
`;
  await q(
    `INSERT INTO app_config (key, value_json, updated_by, updated_at)
     VALUES ('ai.supportKnowledgeMd', ?, NULL, ?)
     ON CONFLICT (key) DO NOTHING`,
    [JSON.stringify(defaultAiMd), Date.now()]
  );
}

async function initDb() {
  const url = getServerEnv().databaseUrl;
  const isDev = getServerEnv().nodeEnv !== 'production';
  
  // Check if we should use SQLite (local development without PostgreSQL)
  if (!url || url.trim().length < 8) {
    if (isDev) {
      console.log('[db] No DATABASE_URL set, using SQLite for local development');
      isSQLite = true;
      await runSQLiteMigrations();
      return { mode: 'sqlite', db: sqliteDb };
    }
    throw new Error(
      'DATABASE_URL is required in production (PostgreSQL connection string, e.g. Neon). Set it in server/.env'
    );
  }
  
  // Check if URL points to a SQLite file
  if (url.startsWith('sqlite:')) {
    console.log('[db] Using SQLite database file');
    isSQLite = true;
    await runSQLiteMigrations();
    return { mode: 'sqlite', db: sqliteDb };
  }
  
  if (pool) return pool;
  pool = new Pool({
    connectionString: url.trim(),
    ssl: { rejectUnauthorized: true },
    max: 16,
    idleTimeoutMillis: 20_000,
    connectionTimeoutMillis: 15_000,
  });
  pool.on('error', (err) => {
    console.error('[pg] pool error', err);
  });
  await runMigrations();
  return pool;
}

function getPool() {
  if (isSQLite) return sqliteDb;
  return pool;
}

module.exports = { initDb, q, one, many, getPool, runMigrations, isSQLiteMode: () => isSQLite };
