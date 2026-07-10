const bcrypt = require('bcryptjs');
const { one, q } = require('./db');
const { allocateCircleId } = require('./circleId');

/** Fixed system publisher for Mart mini-circles. */
const CIRCLE_OFFICIAL_USER_ID = 'circle-official';
const CIRCLE_OFFICIAL_EMAIL = 'official@circle.app';
const CIRCLE_OFFICIAL_PASSWORD = 'CircleOfficial#2026';
const CIRCLE_OFFICIAL_DISPLAY = 'Circle Official';
const CIRCLE_OFFICIAL_AVATAR_KEY = 'mart:circle-official-logo';
const CIRCLE_OFFICIAL_BIO = 'Official Circle publisher for system mini-circles, Mart catalog, and platform tools.';

function now() {
  return Date.now();
}

async function ensureOfficialPublisherAccount() {
  const existing = await one(`SELECT id, circle_id FROM users WHERE id = ? LIMIT 1`, [CIRCLE_OFFICIAL_USER_ID]);
  const t = now();
  if (!existing) {
    const circleId = await allocateCircleId();
    const passwordHash = bcrypt.hashSync(CIRCLE_OFFICIAL_PASSWORD, 12);
    await q(
      `INSERT INTO users (
          id, display_name, created_at, circle_id, email, password_hash,
          is_verified, avatar_url, bio, profile_completed, onboarding_completed, account_status
        ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, 1, 1, 'active')`,
      [
        CIRCLE_OFFICIAL_USER_ID,
        CIRCLE_OFFICIAL_DISPLAY,
        t,
        circleId,
        CIRCLE_OFFICIAL_EMAIL,
        passwordHash,
        CIRCLE_OFFICIAL_AVATAR_KEY,
        CIRCLE_OFFICIAL_BIO,
      ]
    );
    return {
      userId: CIRCLE_OFFICIAL_USER_ID,
      email: CIRCLE_OFFICIAL_EMAIL,
      password: CIRCLE_OFFICIAL_PASSWORD,
      circleId,
      created: true,
    };
  }

  await q(
    `UPDATE users SET
        display_name = ?,
        email = COALESCE(NULLIF(email, ''), ?),
        is_verified = 1,
        avatar_url = COALESCE(NULLIF(avatar_url, ''), ?),
        bio = COALESCE(NULLIF(bio, ''), ?),
        account_status = 'active'
      WHERE id = ?`,
    [CIRCLE_OFFICIAL_DISPLAY, CIRCLE_OFFICIAL_EMAIL, CIRCLE_OFFICIAL_AVATAR_KEY, CIRCLE_OFFICIAL_BIO, CIRCLE_OFFICIAL_USER_ID]
  );

  const row = await one(`SELECT circle_id FROM users WHERE id = ? LIMIT 1`, [CIRCLE_OFFICIAL_USER_ID]);
  return {
    userId: CIRCLE_OFFICIAL_USER_ID,
    email: CIRCLE_OFFICIAL_EMAIL,
    password: CIRCLE_OFFICIAL_PASSWORD,
    circleId: row?.circle_id ? String(row.circle_id) : null,
    created: false,
  };
}

function officialPublisherMeta() {
  return {
    userId: CIRCLE_OFFICIAL_USER_ID,
    displayName: CIRCLE_OFFICIAL_DISPLAY,
    avatarUrl: CIRCLE_OFFICIAL_AVATAR_KEY,
    verificationVariant: 'company',
  };
}

module.exports = {
  CIRCLE_OFFICIAL_USER_ID,
  CIRCLE_OFFICIAL_EMAIL,
  CIRCLE_OFFICIAL_PASSWORD,
  CIRCLE_OFFICIAL_DISPLAY,
  CIRCLE_OFFICIAL_AVATAR_KEY,
  ensureOfficialPublisherAccount,
  officialPublisherMeta,
};
