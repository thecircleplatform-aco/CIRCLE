/**
 * Seed fixtures for Circle Studio sandbox (SQLite).
 */
const DEMO_PASSWORD_HASH = '$2b$12$VGkp/35X0gAEO2fs5bHzf.QfGBsPY/4eSkdytqeHLYmyMws1GlR9u';

function applySandboxSeeds(db, now = Date.now()) {
  db.exec(`
    INSERT OR IGNORE INTO users (id, display_name, created_at, email, password_hash, is_verified, account_status)
    VALUES
      ('studio-demo-user', 'Studio Demo User', ${now}, 'demo@circle.local', '${DEMO_PASSWORD_HASH}', 1, 'active'),
      ('studio-superadmin', 'Studio Reviewer', ${now}, 'admin@circle.local', '${DEMO_PASSWORD_HASH}', 1, 'active'),
      ('studio-fan-2', 'Alex Rivera', ${now}, 'alex@circle.local', '${DEMO_PASSWORD_HASH}', 1, 'active'),
      ('studio-fan-3', 'Sam Chen', ${now}, 'sam@circle.local', '${DEMO_PASSWORD_HASH}', 1, 'active');

    INSERT OR IGNORE INTO user_roles (user_id, role)
    VALUES ('studio-superadmin', 'superadmin');

    INSERT OR IGNORE INTO circles (id, title, created_at, created_by_admin_id)
    VALUES
      ('circle-demo-1', 'Sandbox Circle', ${now}, 'studio-superadmin'),
      ('circle-demo-2', 'Design Lab', ${now}, 'studio-demo-user'),
      ('circle-demo-3', 'Preview Lounge', ${now}, 'studio-fan-2');

    INSERT OR IGNORE INTO studio_contributors (user_id, display_name, trust_tier, created_at)
    VALUES
      ('studio-demo-user', 'Studio Demo User', 'fan', ${now}),
      ('studio-fan-2', 'Alex Rivera', 'fan', ${now});

    INSERT OR IGNORE INTO chats (id, title, created_at)
    VALUES ('circle-main', 'Circle', ${now});

    INSERT OR IGNORE INTO chat_members (chat_id, user_id, joined_at, last_read_at)
    VALUES
      ('circle-main', 'studio-demo-user', ${now}, ${now}),
      ('circle-main', 'studio-superadmin', ${now}, ${now}),
      ('circle-main', 'studio-fan-2', ${now}, ${now});

    INSERT OR IGNORE INTO messages (id, chat_id, sender_id, type, text, status, created_at, ghost_public)
    VALUES
      ('studio-msg-1', 'circle-main', 'studio-fan-2', 'text', 'Hey Circle!', 'sent', ${now - 120000}, 1),
      ('studio-msg-2', 'circle-main', 'studio-demo-user', 'text', 'Welcome to the sandbox preview.', 'sent', ${now - 60000}, 1),
      ('studio-msg-3', 'circle-main', 'studio-superadmin', 'text', 'Edit ChatBubble.circle and watch this thread update live.', 'sent', ${now}, 1);

    INSERT OR IGNORE INTO app_config (key, value_json, updated_by, updated_at)
    VALUES (
      'web.teamMembers',
      '[]',
      'studio-superadmin',
      ${now}
    );

    UPDATE users SET password_hash = '${DEMO_PASSWORD_HASH}'
    WHERE email IN ('demo@circle.local', 'admin@circle.local', 'alex@circle.local', 'sam@circle.local');
  `);
}

async function applySandboxSeedsAsync(q, now = Date.now()) {
  await q(`
    INSERT OR IGNORE INTO users (id, display_name, created_at, email, password_hash, is_verified, account_status)
    VALUES
      ('studio-demo-user', 'Studio Demo User', ?, 'demo@circle.local', ?, 1, 'active'),
      ('studio-superadmin', 'Studio Reviewer', ?, 'admin@circle.local', ?, 1, 'active'),
      ('studio-fan-2', 'Alex Rivera', ?, 'alex@circle.local', ?, 1, 'active'),
      ('studio-fan-3', 'Sam Chen', ?, 'sam@circle.local', ?, 1, 'active')
  `, [now, DEMO_PASSWORD_HASH, now, DEMO_PASSWORD_HASH, now, DEMO_PASSWORD_HASH, now, DEMO_PASSWORD_HASH]);

  await q(`INSERT OR IGNORE INTO user_roles (user_id, role) VALUES ('studio-superadmin', 'superadmin')`);

  await q(`
    INSERT OR IGNORE INTO circles (id, title, created_at, created_by_admin_id)
    VALUES
      ('circle-demo-1', 'Sandbox Circle', ?, 'studio-superadmin'),
      ('circle-demo-2', 'Design Lab', ?, 'studio-demo-user'),
      ('circle-demo-3', 'Preview Lounge', ?, 'studio-fan-2')
  `, [now, now, now]);

  await q(`
    INSERT OR IGNORE INTO studio_contributors (user_id, display_name, trust_tier, created_at)
    VALUES
      ('studio-demo-user', 'Studio Demo User', 'fan', ?),
      ('studio-fan-2', 'Alex Rivera', 'fan', ?)
  `, [now, now]);

  await q(`INSERT OR IGNORE INTO chats (id, title, created_at) VALUES ('circle-main', 'Circle', ?)`, [now]);
  await q(
    `INSERT OR IGNORE INTO chat_members (chat_id, user_id, joined_at, last_read_at) VALUES ('circle-main', 'studio-demo-user', ?, ?), ('circle-main', 'studio-superadmin', ?, ?), ('circle-main', 'studio-fan-2', ?, ?)`,
    [now, now, now, now, now, now]
  );
  await q(
    `INSERT OR IGNORE INTO messages (id, chat_id, sender_id, type, text, status, created_at, ghost_public) VALUES
      ('studio-msg-1', 'circle-main', 'studio-fan-2', 'text', 'Hey Circle!', 'sent', ?, 1),
      ('studio-msg-2', 'circle-main', 'studio-demo-user', 'text', 'Welcome to the sandbox preview.', 'sent', ?, 1),
      ('studio-msg-3', 'circle-main', 'studio-superadmin', 'text', 'Edit ChatBubble.circle and watch this thread update live.', 'sent', ?, 1)`,
    [now - 120000, now - 60000, now]
  );
  await q(
    `INSERT OR IGNORE INTO app_config (key, value_json, updated_by, updated_at) VALUES ('web.teamMembers', '[]', 'studio-superadmin', ?)`,
    [now]
  );
  await q(
    `UPDATE users SET password_hash = ? WHERE email IN ('demo@circle.local', 'admin@circle.local', 'alex@circle.local', 'sam@circle.local')`,
    [DEMO_PASSWORD_HASH]
  );
}

module.exports = { applySandboxSeeds, applySandboxSeedsAsync, DEMO_PASSWORD_HASH };
