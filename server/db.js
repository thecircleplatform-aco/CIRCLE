const { Pool } = require('pg');
const { getServerEnv } = require('./envConfig');

let pool;

/**
 * Convert SQLite-style `?` placeholders to PostgreSQL `$1, $2, ...`
 */
function toPgSql(sql) {
  let n = 0;
  return sql.replace(/\?/g, () => `$${++n}`);
}

/**
 * @param {string} sql
 * @param {unknown[]} [params]
 */
async function q(sql, params = []) {
  if (!pool) throw new Error('Database not initialized; call initDb() first');
  return pool.query(toPgSql(sql), params);
}

async function one(sql, params = []) {
  const r = await q(sql, params);
  return r.rows[0] ?? null;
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
  await q(
    `CREATE UNIQUE INDEX IF NOT EXISTS idx_voice_rooms_one_active_per_circle
      ON voice_rooms(circle_id)
      WHERE ended_at IS NULL`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_voice_rooms_active_started
      ON voice_rooms(started_at DESC)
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
  await q(`ALTER TABLE moderation_reports ADD COLUMN IF NOT EXISTS reason_code TEXT`);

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
}

async function initDb() {
  const url = getServerEnv().databaseUrl;
  if (!url || typeof url !== 'string' || url.trim().length < 8) {
    throw new Error(
      'DATABASE_URL is required (PostgreSQL connection string, e.g. Neon). Set it in server/.env'
    );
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
  return pool;
}

module.exports = { initDb, q, one, many, getPool, runMigrations };
