const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const messageService = require('./messageService');
const { allocateCircleId } = require('./circleId');
const mailService = require('./mailService');
const { one, q } = require('./db');
const { getServerEnv } = require('./envConfig');

const ACCESS_TTL = '15m';
const REFRESH_TTL_SEC = 7 * 24 * 60 * 60;
/** Short-lived pairing code shown as QR on a signed-in device for signing in elsewhere. */
const QR_LOGIN_TTL_MS = 5 * 60 * 1000;
/** Max new accounts per distinct client device fingerprint (registration only). */
const MAX_ACCOUNTS_PER_DEVICE_FINGERPRINT = 3;
const MIN_DEVICE_FINGERPRINT_LEN = 32;

function jwtSecrets() {
  const e = getServerEnv();
  const s = e.jwtSecret;
  if (!s || s.length < 16) {
    if (e.isProd) {
      const err = new Error('JWT_SECRET must be set (min 16 chars) in production');
      err.code = 'CONFIG';
      throw err;
    }
    return {
      access: 'dev-circle-access-secret-min-16chars',
      refresh: 'dev-circle-refresh-secret-min-16ch',
    };
  }
  return {
    access: s,
    refresh: e.jwtRefreshSecret || `${s}_refresh_v1`,
  };
}

function hashRefreshToken(token) {
  return crypto.createHash('sha256').update(token, 'utf8').digest('hex');
}

function signAccess(userId) {
  const { access } = jwtSecrets();
  return jwt.sign({ scope: 'access' }, access, { subject: userId, expiresIn: ACCESS_TTL });
}

function signRefresh(userId, refreshRowId) {
  const { refresh } = jwtSecrets();
  return jwt.sign({ scope: 'refresh', jti: refreshRowId }, refresh, {
    subject: userId,
    expiresIn: REFRESH_TTL_SEC,
  });
}

function publicBaseUrl() {
  const e = getServerEnv();
  return (e.publicAppUrl || `http://localhost:${e.port}`).replace(/\/$/, '');
}

function escapeHtml(s) {
  return String(s)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

async function issueRefreshPair(userId) {
  const now = Date.now();
  const refreshId = crypto.randomUUID();
  const refreshRaw = signRefresh(userId, refreshId);
  const refreshHash = hashRefreshToken(refreshRaw);
  await q(
    `INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)`,
    [refreshId, userId, refreshHash, now + REFRESH_TTL_SEC * 1000, now]
  );
  return { refreshId, refreshRaw };
}

async function buildAuthBundleForUser(userId) {
  const row = await one('SELECT * FROM users WHERE id = ?', [userId]);
  if (!row || !row.id) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const session = await messageService.bootstrapSession({
    userId: row.id,
    displayName: row.display_name,
  });
  const { refreshRaw } = await issueRefreshPair(row.id);
  const accessToken = signAccess(row.id);

  const countryRaw = row.country != null ? String(row.country).trim() : '';
  const country = countryRaw ? countryRaw.slice(0, 96) : null;

  return {
    accessToken,
    refreshToken: refreshRaw,
    userId: row.id,
    circleId: row.circle_id || null,
    displayName: row.display_name,
    email: row.email || null,
    chatId: session.chatId,
    isVerified: Boolean(Number(row.is_verified)),
    accountStatus: row.account_status || (Number(row.profile_completed) ? 'active' : 'pending_completion'),
    requiresCompletion: !Number(row.profile_completed),
    needsOnboarding: !Number(row.onboarding_completed),
    avatarUrl: row.avatar_url || null,
    gender: normalizeGender(row.gender, 'other'),
    country,
  };
}

function validatePasswordStrength(password) {
  if (typeof password !== 'string' || password.length < 8) return false;
  if (!/[a-z]/.test(password)) return false;
  if (!/[A-Z]/.test(password)) return false;
  if (!/\d/.test(password)) return false;
  if (!/[^A-Za-z0-9]/.test(password)) return false;
  return true;
}

async function register({
  displayName,
  email,
  password,
  mobileFingerprint,
  gender,
  country,
  age,
}) {
  const emailNorm = String(email || '').trim().toLowerCase();
  const name = String(displayName || '').trim().slice(0, 64);
  if (name.length < 2) {
    const e = new Error('BAD_DISPLAY_NAME');
    e.code = 'BAD_DISPLAY_NAME';
    throw e;
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    const e = new Error('BAD_EMAIL');
    e.code = 'BAD_EMAIL';
    throw e;
  }
  if (!validatePasswordStrength(password)) {
    const e = new Error('BAD_PASSWORD');
    e.code = 'BAD_PASSWORD';
    throw e;
  }
  const fingerprint =
    typeof mobileFingerprint === 'string' ? mobileFingerprint.trim().slice(0, 256) : '';
  if (!fingerprint || fingerprint.length < MIN_DEVICE_FINGERPRINT_LEN) {
    const e = new Error('BAD_DEVICE_FINGERPRINT');
    e.code = 'BAD_DEVICE_FINGERPRINT';
    throw e;
  }
  const normalizedGender = normalizeGender(gender, 'other');
  const normalizedCountry = typeof country === 'string' ? country.trim().slice(0, 96) : '';
  const ageNum = Number(age);
  const normalizedAge =
    Number.isFinite(ageNum) && ageNum >= 13 && ageNum <= 120 ? Math.round(ageNum) : null;

  const dup = await one('SELECT id FROM users WHERE email = ?', [emailNorm]);
  if (dup) {
    const e = new Error('EMAIL_TAKEN');
    e.code = 'EMAIL_TAKEN';
    throw e;
  }

  const fpRow = await one(
    `SELECT COUNT(*)::int AS c FROM users WHERE mobile_fingerprint = ?`,
    [fingerprint]
  );
  const fpCount = Number(fpRow?.c ?? 0);
  if (fpCount >= MAX_ACCOUNTS_PER_DEVICE_FINGERPRINT) {
    const e = new Error('DEVICE_ACCOUNT_LIMIT');
    e.code = 'DEVICE_ACCOUNT_LIMIT';
    throw e;
  }

  const userId = crypto.randomUUID();
  const circleId = await allocateCircleId();
  const passwordHash = bcrypt.hashSync(password, 12);
  const now = Date.now();
  const verifyToken = crypto.randomBytes(32).toString('hex');
  const verifyExpires = now + 24 * 60 * 60 * 1000;

  await q(
    `INSERT INTO users (
      id, display_name, created_at, circle_id, email, password_hash, is_verified,
      mobile_fingerprint, email_verify_token, email_verify_expires,
      account_status, profile_completed, onboarding_completed, gender, country, age
    ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, 'active', 1, 0, ?, ?, ?)`,
    [
      userId,
      name,
      now,
      circleId,
      emailNorm,
      passwordHash,
      fingerprint || null,
      verifyToken,
      verifyExpires,
      normalizedGender,
      normalizedCountry || null,
      normalizedAge,
    ]
  );

  const session = await messageService.bootstrapSession({ userId, displayName: name });
  const { refreshRaw } = await issueRefreshPair(userId);
  const accessToken = signAccess(userId);

  const officialBroadcastService = require('./officialBroadcastService');
  void officialBroadcastService
    .ensureOfficialBroadcastMember(userId)
    .catch((err) => console.error('[auth] official broadcast join', err));

  const verifyUrl = `${publicBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
  void mailService
    .sendMail({
      to: emailNorm,
      subject: 'Verify your Circle email',
      text: `Welcome to Circle, ${name}.\n\nYour Circle ID: ${circleId}\n\nVerify your email (link expires in 24 hours):\n${verifyUrl}`,
      html: `<p>Welcome to Circle, <strong>${escapeHtml(name)}</strong>.</p><p>Your Circle ID: <strong style="font-size:18px;letter-spacing:0.06em">${escapeHtml(
        circleId
      )}</strong></p><p><a href="${verifyUrl}">Verify email</a></p>`,
    })
    .catch((err) => console.error('[auth] verification mail', err));

  return {
    accessToken,
    refreshToken: refreshRaw,
    userId,
    circleId,
    displayName: name,
    email: emailNorm,
    chatId: session.chatId,
    isVerified: false,
    accountStatus: 'active',
    requiresCompletion: false,
    needsOnboarding: true,
    avatarUrl: null,
    gender: normalizedGender,
    country: normalizedCountry || null,
  };
}

async function login({ emailOrCircleId, password }) {
  const raw = String(emailOrCircleId || '').trim();
  if (!raw || typeof password !== 'string' || password.length < 1) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }

  let row = null;
  if (raw.includes('@')) {
    row = await one('SELECT * FROM users WHERE email = ?', [raw.toLowerCase()]);
  } else {
    const idPart = raw.toUpperCase().replace(/\s+/g, '');
    row = await one('SELECT * FROM users WHERE circle_id = ?', [idPart]);
  }

  if (!row || !row.password_hash) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }
  if (!bcrypt.compareSync(password, row.password_hash)) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }

  const deletedAt = readAccountDeletedAt(row);
  if (deletedAt) {
    if (await purgeUserIfDeletionExpired(row.id, deletedAt)) {
      const e = new Error('BAD_CREDENTIALS');
      e.code = 'BAD_CREDENTIALS';
      throw e;
    }
    return {
      ok: true,
      pendingDeletion: true,
      userId: row.id,
      circleId: row.circle_id || null,
      displayName: row.display_name,
      email: row.email || null,
      deletedAt,
      restoreUntil: deletedAt + ACCOUNT_DELETION_GRACE_MS,
    };
  }

  return await buildAuthBundleForUser(row.id);
}

async function refresh(refreshToken) {
  if (typeof refreshToken !== 'string' || refreshToken.length < 20) {
    const e = new Error('BAD_REFRESH');
    e.code = 'BAD_REFRESH';
    throw e;
  }
  const { refresh: secret } = jwtSecrets();
  let payload;
  try {
    payload = jwt.verify(refreshToken, secret);
  } catch {
    const e = new Error('BAD_REFRESH');
    e.code = 'BAD_REFRESH';
    throw e;
  }
  if (payload.scope !== 'refresh' || typeof payload.jti !== 'string') {
    const e = new Error('BAD_REFRESH');
    e.code = 'BAD_REFRESH';
    throw e;
  }
  const userId = payload.sub;
  const h = hashRefreshToken(refreshToken);
  const row = await one(
    'SELECT * FROM refresh_tokens WHERE id = ? AND user_id = ? AND token_hash = ? AND expires_at > ?',
    [payload.jti, userId, h, Date.now()]
  );
  if (!row) {
    const e = new Error('BAD_REFRESH');
    e.code = 'BAD_REFRESH';
    throw e;
  }

  await q('DELETE FROM refresh_tokens WHERE id = ?', [payload.jti]);
  const { refreshRaw } = await issueRefreshPair(userId);
  const accessToken = signAccess(userId);

  const u = await one(
    'SELECT display_name, email, circle_id, is_verified, account_status, profile_completed, onboarding_completed, avatar_url, gender, country, account_deleted_at FROM users WHERE id = ?',
    [userId]
  );
  if (u && readAccountDeletedAt(u)) {
    const e = new Error('ACCOUNT_PENDING_DELETION');
    e.code = 'ACCOUNT_PENDING_DELETION';
    throw e;
  }
  const chatRow = await one(
    'SELECT chat_id FROM chat_members WHERE user_id = ? ORDER BY joined_at DESC LIMIT 1',
    [userId]
  );
  const chatId = chatRow?.chat_id || messageService.DEFAULT_CHAT_ID;
  const countryRaw = u?.country != null ? String(u.country).trim() : '';
  const country = countryRaw ? countryRaw.slice(0, 96) : null;
  return {
    accessToken,
    refreshToken: refreshRaw,
    userId,
    circleId: u?.circle_id || null,
    displayName: u?.display_name || 'Circle user',
    email: u?.email || null,
    chatId,
    isVerified: Boolean(Number(u?.is_verified)),
    accountStatus: u?.account_status || (Number(u?.profile_completed) ? 'active' : 'pending_completion'),
    requiresCompletion: !Number(u?.profile_completed),
    needsOnboarding: !Number(u?.onboarding_completed),
    avatarUrl: u?.avatar_url || null,
    gender: normalizeGender(u?.gender, 'other'),
    country,
  };
}

async function completeLegacyAccount(userId, { displayName, email, password }) {
  const row = await one('SELECT id, display_name, email, circle_id, profile_completed FROM users WHERE id = ?', [
    userId,
  ]);
  if (!row) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const name =
    typeof displayName === 'string' && displayName.trim().length >= 2
      ? displayName.trim().slice(0, 64)
      : String(row.display_name || 'Circle user').trim().slice(0, 64);
  const emailNorm = String(email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    const e = new Error('BAD_EMAIL');
    e.code = 'BAD_EMAIL';
    throw e;
  }
  if (typeof password !== 'string' || password.length < 8) {
    const e = new Error('BAD_PASSWORD');
    e.code = 'BAD_PASSWORD';
    throw e;
  }
  const emailDup = await one('SELECT id FROM users WHERE email = ? AND id <> ?', [emailNorm, userId]);
  if (emailDup) {
    const e = new Error('EMAIL_TAKEN');
    e.code = 'EMAIL_TAKEN';
    throw e;
  }
  const passwordHash = bcrypt.hashSync(password, 12);
  const circleId = row.circle_id || (await allocateCircleId());
  await q(
    `UPDATE users
     SET display_name = ?, email = ?, password_hash = ?, circle_id = ?,
         profile_completed = 1, account_status = 'active'
     WHERE id = ?`,
    [name, emailNorm, passwordHash, circleId, userId]
  );
  return { ok: true, circleId, email: emailNorm, displayName: name };
}

async function completeOnboarding(userId) {
  await q("UPDATE users SET onboarding_completed = 1 WHERE id = ?", [userId]);
  return { ok: true };
}

async function updateProfile(userId, { displayName, avatarUrl }) {
  const row = await one('SELECT id, display_name, avatar_url FROM users WHERE id = ?', [userId]);
  if (!row) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const nextName =
    typeof displayName === 'string' && displayName.trim().length >= 2
      ? displayName.trim().slice(0, 64)
      : String(row.display_name || 'Circle user').trim().slice(0, 64) || 'Circle user';
  let nextAvatar = null;
  if (typeof avatarUrl === 'string') {
    const trimmed = avatarUrl.trim();
    if (trimmed.length > 0) {
      nextAvatar = trimmed.slice(0, 2048);
    }
  } else if (typeof row.avatar_url === 'string' && row.avatar_url.trim()) {
    nextAvatar = row.avatar_url.trim().slice(0, 2048);
  }
  await q('UPDATE users SET display_name = ?, avatar_url = ? WHERE id = ?', [nextName, nextAvatar, userId]);
  return { ok: true, displayName: nextName, avatarUrl: nextAvatar };
}

function normalizeAudience(value, fallback) {
  const v = String(value || '')
    .trim()
    .toLowerCase();
  if (v === 'everyone' || v === 'followers' || v === 'nobody') return v;
  return fallback;
}

function asBool(v) {
  return Boolean(v);
}

function safeJsonParse(raw, fallback) {
  try {
    const v = JSON.parse(String(raw || ''));
    return v && typeof v === 'object' ? v : fallback;
  } catch {
    return fallback;
  }
}

function normalizeGender(value, fallback = 'other') {
  const v = String(value || '')
    .trim()
    .toLowerCase();
  if (v === 'male' || v === 'female' || v === 'other') return v;
  return fallback;
}

async function getAccountCenter(userId) {
  const row = await one(
    `SELECT
      id, display_name, circle_id, email, is_verified, avatar_url, bio, gender, age,
      who_can_message, who_can_invite, profile_visibility, read_receipts,
      notify_messages, notify_circle_activity, notify_voice_reminders, notify_mentions, notify_email,
      profile_banner_url, profile_accent, profile_location, profile_languages, profile_interests,
      profile_purpose, profile_occupation, profile_relationship, profile_website, profile_privacy_json,
      translation_lang
    FROM users
    WHERE id = ?`,
    [userId]
  );
  if (!row) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const blocked = await one(
    'SELECT COUNT(*)::int AS count FROM blocked_users WHERE blocker_user_id = ?',
    [userId]
  );
  return {
    user: {
      userId: row.id,
      displayName: row.display_name || 'Circle user',
      circleId: row.circle_id || null,
      email: row.email || null,
      isVerified: Boolean(Number(row.is_verified)),
      avatarUrl: row.avatar_url || null,
      bio: row.bio || '',
      gender: normalizeGender(row.gender, 'other'),
      age: row.age != null ? Number(row.age) : null,
      profileBannerUrl: row.profile_banner_url || null,
      profileAccent: row.profile_accent || null,
      profileLocation: row.profile_location || '',
      profileLanguages: row.profile_languages || '',
      profileInterests: row.profile_interests || '',
      profilePurpose: row.profile_purpose || '',
      profileOccupation: row.profile_occupation || '',
      profileRelationship: row.profile_relationship || '',
      profileWebsite: row.profile_website || '',
      profilePrivacy: safeJsonParse(row.profile_privacy_json, {}),
      preferredLanguage: String(row.translation_lang || 'en').slice(0, 12),
    },
    privacy: {
      whoCanMessage: normalizeAudience(row.who_can_message, 'everyone'),
      whoCanInvite: normalizeAudience(row.who_can_invite, 'everyone'),
      profileVisibility: normalizeAudience(row.profile_visibility, 'everyone'),
      readReceipts: Boolean(Number(row.read_receipts)),
      blockedUsersCount: Number(blocked?.count || 0),
    },
    notifications: {
      messages: Boolean(Number(row.notify_messages)),
      circleActivity: Boolean(Number(row.notify_circle_activity)),
      voiceRoomReminders: Boolean(Number(row.notify_voice_reminders)),
      mentions: Boolean(Number(row.notify_mentions)),
      emailNotifications: Boolean(Number(row.notify_email)),
    },
  };
}

function buildSecurityScanNote(snap) {
  const parts = [];
  if (snap.blockedByCount > 0) {
    parts.push(
      `${snap.blockedByCount} other account(s) currently list you as blocked in Circle (stored server-side).`
    );
  } else {
    parts.push('No other accounts currently list you as blocked in Circle.');
  }
  if (snap.pendingModerationReports > 0) {
    parts.push(`${snap.pendingModerationReports} open moderation report(s) reference your user.`);
  } else {
    parts.push('No open moderation reports target your user ID.');
  }
  if (snap.postingMuted) {
    parts.push('Posting is temporarily limited on your account until the mute window ends.');
  } else {
    parts.push('Posting limits are in the normal tier.');
  }
  const nGhost = Number(snap.ghostLanguageRemovals || 0);
  if (nGhost > 0) {
    parts.push(
      `${nGhost} message(s) were removed by Ghost for language that breaks circle rules (profanity, slurs, or racism).`
    );
  }
  return parts.join(' ');
}

/**
 * Live trust / visibility snapshot for Circle Status (counts + derived scores).
 * `lastSecurityScanAt` / `securityScanSummary` come from the last explicit refresh unless empty.
 */
async function computeAccountTrustSnapshot(userId) {
  const uid = String(userId || '').trim();
  if (uid.length < 8) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const row = await one(
    `SELECT
       posting_muted_until,
       COALESCE(profile_security_scan_at, 0) AS profile_security_scan_at,
       COALESCE(profile_security_scan_note, '') AS profile_security_scan_note
     FROM users
     WHERE id = ?`,
    [uid]
  );
  if (!row) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const blockedBy = await one('SELECT COUNT(*) AS c FROM blocked_users WHERE blocked_user_id = ?', [uid]);
  const iBlocked = await one('SELECT COUNT(*) AS c FROM blocked_users WHERE blocker_user_id = ?', [uid]);
  const pendingReports = await one(
    `SELECT COUNT(*) AS c FROM moderation_reports
      WHERE target_type = 'user' AND target_id = ? AND status = 'pending'`,
    [uid]
  );
  const ghostLanguageRemovals = await one(
    `SELECT COUNT(*) AS c
       FROM moderation_reports mr
       INNER JOIN messages m ON m.id = mr.target_id
      WHERE mr.target_type = 'message'
        AND mr.reason = 'ghost_auto_profanity'
        AND m.sender_id = ?`,
    [uid]
  );
  const nBlockedBy = Number(blockedBy?.c || 0);
  const nIBlocked = Number(iBlocked?.c || 0);
  const nPending = Number(pendingReports?.c || 0);
  const nGhostRemovals = Number(ghostLanguageRemovals?.c || 0);
  const mutedUntil = Number(row.posting_muted_until || 0);
  const postingMuted = mutedUntil > Date.now();

  let health = 94;
  health -= Math.min(36, nBlockedBy * 6);
  health -= Math.min(18, nPending * 6);
  health -= Math.min(28, nGhostRemovals * 9);
  if (postingMuted) health -= 22;
  health -= Math.min(12, nIBlocked * 2);
  health = Math.round(Math.max(32, Math.min(98, health)));
  const attention = 100 - health;
  const shadowRisk = Math.min(
    32,
    nBlockedBy * 4 + nPending * 5 + nGhostRemovals * 6 + (postingMuted ? 10 : 0)
  );

  const scanAt = Number(row.profile_security_scan_at || 0);
  const scanNoteRaw = typeof row.profile_security_scan_note === 'string' ? row.profile_security_scan_note.trim() : '';

  return {
    blockedByCount: nBlockedBy,
    iBlockedCount: nIBlocked,
    pendingModerationReports: nPending,
    ghostLanguageRemovals: nGhostRemovals,
    postingMuted,
    healthPercent: health,
    attentionPercent: attention,
    shadowRelativeRisk: shadowRisk,
    lastSecurityScanAt: scanAt > 0 ? scanAt : null,
    securityScanSummary: scanNoteRaw.length > 0 ? scanNoteRaw : null,
    generatedAt: Date.now(),
  };
}

async function getAccountTrustSnapshot(userId) {
  return computeAccountTrustSnapshot(userId);
}

async function refreshAccountTrustSnapshot(userId) {
  const snap = await computeAccountTrustSnapshot(userId);
  const now = Date.now();
  const note = buildSecurityScanNote(snap);
  await q(`UPDATE users SET profile_security_scan_at = ?, profile_security_scan_note = ? WHERE id = ?`, [
    now,
    note.slice(0, 1200),
    userId,
  ]);
  return {
    ...snap,
    lastSecurityScanAt: now,
    securityScanSummary: note,
    generatedAt: now,
  };
}

function sliceStr(v, max) {
  if (typeof v !== 'string') return null;
  const t = v.trim();
  if (!t) return '';
  return t.slice(0, max);
}

function mergeProfilePrivacy(existing, incoming) {
  const base =
    existing && typeof existing === 'object' && !Array.isArray(existing) ? { ...existing } : {};
  if (!incoming || typeof incoming !== 'object' || Array.isArray(incoming)) return base;
  const allowed = new Set(['public', 'circles', 'connections', 'private']);
  for (const [k, val] of Object.entries(incoming)) {
    if (typeof k !== 'string' || k.length > 48) continue;
    const s = String(val || '').toLowerCase();
    if (allowed.has(s)) base[k.slice(0, 48)] = s;
  }
  return base;
}

async function updateExtendedProfile(userId, body) {
  const row = await one(
    `SELECT id, display_name, bio, avatar_url, gender, profile_banner_url, profile_accent,
            profile_location, profile_languages, profile_interests, profile_purpose,
            profile_occupation, profile_relationship, profile_website, profile_privacy_json
     FROM users WHERE id = ?`,
    [userId]
  );
  if (!row) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const {
    displayName,
    bio,
    avatarUrl,
    gender,
    profileBannerUrl,
    profileAccent,
    profileLocation,
    profileLanguages,
    profileInterests,
    profilePurpose,
    profileOccupation,
    profileRelationship,
    profileWebsite,
    profilePrivacy,
    age,
  } = body || {};
  const nextName =
    typeof displayName === 'string' && displayName.trim().length >= 2
      ? displayName.trim().slice(0, 64)
      : String(row.display_name || 'Circle user').trim().slice(0, 64) || 'Circle user';
  const nextBio =
    typeof bio === 'string'
      ? bio.trim().slice(0, 480)
      : typeof row.bio === 'string'
      ? row.bio.slice(0, 480)
      : '';
  let nextAvatar = null;
  if (typeof avatarUrl === 'string') {
    const trimmed = avatarUrl.trim();
    if (trimmed.length > 0) nextAvatar = trimmed.slice(0, 2048);
  } else if (typeof row.avatar_url === 'string' && row.avatar_url.trim()) {
    nextAvatar = row.avatar_url.trim().slice(0, 2048);
  }
  const nextGender = normalizeGender(gender, normalizeGender(row.gender, 'other'));
  let nextAge = row.age != null ? Number(row.age) : null;
  if (age !== undefined) {
    const ageNum = Number(age);
    nextAge = Number.isFinite(ageNum) && ageNum >= 13 && ageNum <= 120 ? Math.round(ageNum) : null;
  }

  const coalesceCol = (incoming, col, max) =>
    incoming !== undefined ? sliceStr(incoming, max) ?? '' : String(row[col] || '').slice(0, max);

  const nextBanner =
    profileBannerUrl !== undefined
      ? typeof profileBannerUrl === 'string' && profileBannerUrl.trim()
        ? profileBannerUrl.trim().slice(0, 2048)
        : null
      : row.profile_banner_url || null;
  const nextAccent =
    profileAccent !== undefined
      ? typeof profileAccent === 'string' && /^#[0-9A-Fa-f]{6}$/.test(profileAccent.trim())
        ? profileAccent.trim().toLowerCase()
        : null
      : row.profile_accent || null;

  const nextLoc = coalesceCol(profileLocation, 'profile_location', 120);
  const nextLang = coalesceCol(profileLanguages, 'profile_languages', 400);
  const nextInt = coalesceCol(profileInterests, 'profile_interests', 400);
  const nextPurp = coalesceCol(profilePurpose, 'profile_purpose', 200);
  const nextOcc = coalesceCol(profileOccupation, 'profile_occupation', 120);
  const nextRel = coalesceCol(profileRelationship, 'profile_relationship', 40);
  const nextWeb = coalesceCol(profileWebsite, 'profile_website', 300);

  const prevPriv = safeJsonParse(row.profile_privacy_json, {});
  const nextPrivObj =
    profilePrivacy !== undefined && profilePrivacy !== null
      ? mergeProfilePrivacy(prevPriv, profilePrivacy)
      : prevPriv;
  const nextPrivStr = JSON.stringify(nextPrivObj).slice(0, 8000);

  await q(
    `UPDATE users SET
        display_name = ?, bio = ?, avatar_url = ?, gender = ?, age = ?,
        profile_banner_url = ?, profile_accent = ?,
        profile_location = ?, profile_languages = ?, profile_interests = ?, profile_purpose = ?,
        profile_occupation = ?, profile_relationship = ?, profile_website = ?,
        profile_privacy_json = ?, last_profile_active_at = ?
     WHERE id = ?`,
    [
      nextName,
      nextBio,
      nextAvatar,
      nextGender,
      nextAge,
      nextBanner,
      nextAccent,
      nextLoc,
      nextLang,
      nextInt,
      nextPurp,
      nextOcc,
      nextRel,
      nextWeb,
      nextPrivStr,
      Date.now(),
      userId,
    ]
  );
  return {
    displayName: nextName,
    bio: nextBio,
    avatarUrl: nextAvatar,
    gender: nextGender,
    age: nextAge,
    profileBannerUrl: nextBanner,
    profileAccent: nextAccent,
    profileLocation: nextLoc,
    profileLanguages: nextLang,
    profileInterests: nextInt,
    profilePurpose: nextPurp,
    profileOccupation: nextOcc,
    profileRelationship: nextRel,
    profileWebsite: nextWeb,
    profilePrivacy: nextPrivObj,
  };
}

async function getSavedDrops(userId) {
  const rows = await q(
    `SELECT
      p.id,
      p.author_user_id,
      p.circle_id,
      p.visibility,
      p.text,
      p.original_text,
      p.image_url,
      p.video_url,
      p.language_code,
      p.post_type,
      p.payload_json,
      p.detected_topics_json,
      p.reach_state,
      p.view_count,
      p.ai_risk_score,
      p.video_duration_ms,
      p.created_at,
      u.display_name,
      u.avatar_url,
      c.slug AS circle_slug,
      c.title AS circle_title,
      COALESCE(l.like_count, 0)::bigint AS like_count,
      COALESCE(r.reply_count, 0)::bigint AS reply_count,
      COALESCE(rd.redrop_count, 0)::bigint AS redrop_count,
      0::bigint AS author_total_views,
      0::bigint AS author_total_likes,
      0::bigint AS author_circles_gained,
      0::bigint AS author_weekly_growth,
      EXISTS(SELECT 1 FROM likes ml WHERE ml.post_id = p.id AND ml.user_id = ?) AS liked_by_me,
      TRUE AS saved_by_me,
      EXISTS(SELECT 1 FROM follows fo WHERE fo.follower_user_id = ? AND fo.target_user_id = p.author_user_id) AS author_followed_by_me,
      s.saved_at
    FROM saved_posts s
    JOIN posts p ON p.id = s.post_id
    LEFT JOIN users u ON u.id = p.author_user_id
    LEFT JOIN circles c ON c.id = p.circle_id
    LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS like_count FROM likes GROUP BY post_id) l ON l.post_id = p.id
    LEFT JOIN (SELECT post_id, COUNT(*)::bigint AS reply_count FROM replies GROUP BY post_id) r ON r.post_id = p.id
    LEFT JOIN (
      SELECT post_id, COUNT(*)::bigint AS redrop_count
      FROM feed_signals WHERE signal_type = 'redrop' GROUP BY post_id
    ) rd ON rd.post_id = p.id
    WHERE s.user_id = ?
      AND p.moderation_state <> 'blocked'
      AND p.reach_state <> 'frozen'
    ORDER BY s.saved_at DESC
    LIMIT 200`,
    [userId, userId, userId]
  );
  return rows.rows.map((r) => ({
    id: r.id,
    authorUserId: r.author_user_id,
    authorName: r.display_name || 'Circle user',
    authorAvatarUrl: r.avatar_url || null,
    circleId: r.circle_id || null,
    circleSlug: r.circle_slug || 'public',
    circleTitle: r.circle_title || 'Public Profile',
    visibility: r.visibility === 'public' ? 'public' : 'circle',
    text: String(r.text || ''),
    originalText: String(r.original_text || r.text || ''),
    imageUrl: r.image_url || null,
    videoUrl: r.video_url || null,
    languageCode: r.language_code || 'en',
    createdAt: Number(r.created_at || 0),
    likeCount: Number(r.like_count || 0),
    replyCount: Number(r.reply_count || 0),
    redropCount: Number(r.redrop_count || 0),
    likedByMe: Boolean(r.liked_by_me),
    savedByMe: true,
    authorFollowedByMe: Boolean(r.author_followed_by_me),
    authorCircledByMe: Boolean(r.author_followed_by_me),
    topic: 'general',
    postType: r.post_type || 'text',
    payload: safeJsonParse(r.payload_json, {}),
    detectedTopics: safeJsonParse(r.detected_topics_json, []),
    reachState: r.reach_state || 'normal',
    viewCount: Number(r.view_count || 0),
    aiRiskScore: Number(r.ai_risk_score || 0),
    videoDurationMs: r.video_duration_ms != null ? Number(r.video_duration_ms) : null,
    authorTotalViews: Number(r.author_total_views || 0),
    authorTotalLikes: Number(r.author_total_likes || 0),
    authorCirclesGained: Number(r.author_circles_gained || 0),
    authorWeeklyGrowth: Number(r.author_weekly_growth || 0),
    savedAt: Number(r.saved_at || 0),
    kind: r.video_url ? 'video' : 'post',
  }));
}

async function updatePrivacy(userId, body) {
  const whoCanMessage = normalizeAudience(body?.whoCanMessage, 'everyone');
  const whoCanInvite = normalizeAudience(body?.whoCanInvite, 'everyone');
  const profileVisibility = normalizeAudience(body?.profileVisibility, 'everyone');
  const readReceipts = asBool(body?.readReceipts);
  await q(
    `UPDATE users
     SET who_can_message = ?, who_can_invite = ?, profile_visibility = ?, read_receipts = ?
     WHERE id = ?`,
    [whoCanMessage, whoCanInvite, profileVisibility, readReceipts ? 1 : 0, userId]
  );
  return { whoCanMessage, whoCanInvite, profileVisibility, readReceipts };
}

async function updateNotifications(userId, body) {
  const messages = asBool(body?.messages);
  const circleActivity = asBool(body?.circleActivity);
  const voiceRoomReminders = asBool(body?.voiceRoomReminders);
  const mentions = asBool(body?.mentions);
  const emailNotifications = asBool(body?.emailNotifications);
  await q(
    `UPDATE users
     SET notify_messages = ?, notify_circle_activity = ?, notify_voice_reminders = ?, notify_mentions = ?, notify_email = ?
     WHERE id = ?`,
    [
      messages ? 1 : 0,
      circleActivity ? 1 : 0,
      voiceRoomReminders ? 1 : 0,
      mentions ? 1 : 0,
      emailNotifications ? 1 : 0,
      userId,
    ]
  );
  return { messages, circleActivity, voiceRoomReminders, mentions, emailNotifications };
}

async function changeEmail(userId, nextEmail) {
  const emailNorm = String(nextEmail || '')
    .trim()
    .toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    const e = new Error('BAD_EMAIL');
    e.code = 'BAD_EMAIL';
    throw e;
  }
  const dup = await one('SELECT id FROM users WHERE email = ? AND id <> ?', [emailNorm, userId]);
  if (dup) {
    const e = new Error('EMAIL_TAKEN');
    e.code = 'EMAIL_TAKEN';
    throw e;
  }
  await q('UPDATE users SET email = ?, is_verified = 0 WHERE id = ?', [emailNorm, userId]);
  return { email: emailNorm, isVerified: false };
}

async function changePassword(userId, currentPassword, nextPassword) {
  const row = await one('SELECT password_hash FROM users WHERE id = ?', [userId]);
  if (!row || !row.password_hash) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }
  if (!bcrypt.compareSync(String(currentPassword || ''), row.password_hash)) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }
  if (typeof nextPassword !== 'string' || nextPassword.length < 8) {
    const e = new Error('BAD_PASSWORD');
    e.code = 'BAD_PASSWORD';
    throw e;
  }
  await q('UPDATE users SET password_hash = ? WHERE id = ?', [bcrypt.hashSync(nextPassword, 12), userId]);
  return { ok: true };
}

async function listActiveSessions(userId) {
  const now = Date.now();
  const rows = await q(
    'SELECT id, created_at, expires_at FROM refresh_tokens WHERE user_id = ? AND expires_at > ? ORDER BY created_at DESC',
    [userId, now]
  );
  return rows.rows.map((r) => ({
    id: r.id,
    createdAt: Number(r.created_at || 0),
    expiresAt: Number(r.expires_at || 0),
  }));
}

async function logoutAllSessions(userId) {
  await q('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
}

async function revokeSession(userId, sessionId) {
  const sid = String(sessionId || '').trim();
  if (!sid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const hit = await one('SELECT id FROM refresh_tokens WHERE id = ? AND user_id = ?', [sid, userId]);
  if (!hit) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  await q('DELETE FROM refresh_tokens WHERE id = ? AND user_id = ?', [sid, userId]);
  return { ok: true };
}

async function createQrLoginChallenge(userId) {
  const uid = String(userId || '').trim();
  if (!uid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  await q('DELETE FROM qr_login_challenges WHERE user_id = ? AND consumed_at IS NULL', [uid]);
  const id = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + QR_LOGIN_TTL_MS;
  await q(
    `INSERT INTO qr_login_challenges (id, user_id, created_at, expires_at, consumed_at) VALUES (?, ?, ?, ?, NULL)`,
    [id, uid, now, expiresAt]
  );
  return { challengeId: id, expiresAt };
}

async function redeemQrLoginChallenge(challengeId) {
  const cid = String(challengeId || '').trim();
  if (!cid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const row = await one('SELECT * FROM qr_login_challenges WHERE id = ?', [cid]);
  if (!row) {
    const e = new Error('QR_NOT_FOUND');
    e.code = 'QR_NOT_FOUND';
    throw e;
  }
  if (row.consumed_at != null) {
    const e = new Error('QR_USED');
    e.code = 'QR_USED';
    throw e;
  }
  const now = Date.now();
  if (Number(row.expires_at) < now) {
    const e = new Error('QR_EXPIRED');
    e.code = 'QR_EXPIRED';
    throw e;
  }
  const bundle = await buildAuthBundleForUser(row.user_id);
  await q('UPDATE qr_login_challenges SET consumed_at = ? WHERE id = ?', [now, cid]);
  return bundle;
}

/** Desktop sign-in: PC shows QR, phone approves while signed in. */
async function createDesktopQrLoginPairing() {
  const id = crypto.randomUUID();
  const now = Date.now();
  const expiresAt = now + QR_LOGIN_TTL_MS;
  await q(
    `INSERT INTO qr_desktop_pairings (id, user_id, created_at, expires_at, consumed_at) VALUES (?, NULL, ?, ?, NULL)`,
    [id, now, expiresAt]
  );
  return { challengeId: id, expiresAt };
}

async function approveDesktopQrLoginPairing(challengeId, userId) {
  const cid = String(challengeId || '').trim();
  const uid = String(userId || '').trim();
  if (!cid || !uid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const row = await one('SELECT * FROM qr_desktop_pairings WHERE id = ?', [cid]);
  if (!row) {
    const e = new Error('QR_NOT_FOUND');
    e.code = 'QR_NOT_FOUND';
    throw e;
  }
  if (row.consumed_at != null) {
    const e = new Error('QR_USED');
    e.code = 'QR_USED';
    throw e;
  }
  const now = Date.now();
  if (Number(row.expires_at) < now) {
    const e = new Error('QR_EXPIRED');
    e.code = 'QR_EXPIRED';
    throw e;
  }
  if (row.user_id && String(row.user_id) !== uid) {
    const e = new Error('QR_USED');
    e.code = 'QR_USED';
    throw e;
  }
  if (!row.user_id) {
    await q('UPDATE qr_desktop_pairings SET user_id = ? WHERE id = ?', [uid, cid]);
  }
  return { ok: true, challengeId: cid, expiresAt: Number(row.expires_at) };
}

async function pollDesktopQrLoginPairing(challengeId) {
  const cid = String(challengeId || '').trim();
  if (!cid) {
    const e = new Error('BAD_REQUEST');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const row = await one('SELECT * FROM qr_desktop_pairings WHERE id = ?', [cid]);
  if (!row) {
    const e = new Error('QR_NOT_FOUND');
    e.code = 'QR_NOT_FOUND';
    throw e;
  }
  if (row.consumed_at != null) {
    const e = new Error('QR_USED');
    e.code = 'QR_USED';
    throw e;
  }
  const now = Date.now();
  if (Number(row.expires_at) < now) {
    const e = new Error('QR_EXPIRED');
    e.code = 'QR_EXPIRED';
    throw e;
  }
  if (!row.user_id) {
    return { pending: true, expiresAt: Number(row.expires_at) };
  }
  const bundle = await buildAuthBundleForUser(row.user_id);
  await q('UPDATE qr_desktop_pairings SET consumed_at = ? WHERE id = ?', [now, cid]);
  return { pending: false, ...bundle };
}

const ACCOUNT_DELETION_GRACE_MS = 30 * 24 * 60 * 60 * 1000;

function readAccountDeletedAt(row) {
  if (!row) return null;
  const n = Number(row.account_deleted_at);
  return Number.isFinite(n) && n > 0 ? n : null;
}

async function purgeUserIfDeletionExpired(userId, deletedAt) {
  if (Date.now() - deletedAt >= ACCOUNT_DELETION_GRACE_MS) {
    await q('DELETE FROM users WHERE id = ?', [userId]);
    return true;
  }
  return false;
}

async function deleteAccount(userId) {
  const now = Date.now();
  await q('DELETE FROM refresh_tokens WHERE user_id = ?', [userId]);
  await q(
    `UPDATE users SET account_deleted_at = ?, account_status = 'pending_deletion' WHERE id = ?`,
    [now, userId]
  );
}

async function restoreDeletedAccount({ emailOrCircleId, password }) {
  const raw = String(emailOrCircleId || '').trim();
  if (!raw || typeof password !== 'string' || password.length < 1) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }

  let row = null;
  if (raw.includes('@')) {
    row = await one('SELECT * FROM users WHERE email = ?', [raw.toLowerCase()]);
  } else {
    const idPart = raw.toUpperCase().replace(/\s+/g, '');
    row = await one('SELECT * FROM users WHERE circle_id = ?', [idPart]);
  }

  if (!row || !row.password_hash) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }
  if (!bcrypt.compareSync(password, row.password_hash)) {
    const e = new Error('BAD_CREDENTIALS');
    e.code = 'BAD_CREDENTIALS';
    throw e;
  }

  const deletedAt = readAccountDeletedAt(row);
  if (!deletedAt) {
    const e = new Error('NOT_PENDING_DELETION');
    e.code = 'NOT_PENDING_DELETION';
    throw e;
  }
  if (await purgeUserIfDeletionExpired(row.id, deletedAt)) {
    const e = new Error('DELETION_EXPIRED');
    e.code = 'DELETION_EXPIRED';
    throw e;
  }

  await q(
    `UPDATE users SET account_deleted_at = NULL, account_status = 'active' WHERE id = ?`,
    [row.id]
  );
  return await buildAuthBundleForUser(row.id);
}

async function verifyEmail(token) {
  const t = typeof token === 'string' ? token.trim() : '';
  if (!t) {
    const e = new Error('BAD_TOKEN');
    e.code = 'BAD_TOKEN';
    throw e;
  }
  const row = await one(
    'SELECT id FROM users WHERE email_verify_token = ? AND email_verify_expires IS NOT NULL AND email_verify_expires > ?',
    [t, Date.now()]
  );
  if (!row) {
    const e = new Error('BAD_TOKEN');
    e.code = 'BAD_TOKEN';
    throw e;
  }
  await q(
    'UPDATE users SET is_verified = 1, email_verify_token = NULL, email_verify_expires = NULL WHERE id = ?',
    [row.id]
  );
  return { ok: true };
}

async function resendVerification(userId) {
  const row = await one(
    'SELECT id, display_name, email, is_verified FROM users WHERE id = ? AND email IS NOT NULL',
    [userId]
  );
  if (!row || !row.email) {
    const e = new Error('NOT_FOUND');
    e.code = 'NOT_FOUND';
    throw e;
  }
  if (Number(row.is_verified)) {
    const e = new Error('ALREADY_VERIFIED');
    e.code = 'ALREADY_VERIFIED';
    throw e;
  }
  const now = Date.now();
  const verifyToken = crypto.randomBytes(32).toString('hex');
  const verifyExpires = now + 24 * 60 * 60 * 1000;
  await q('UPDATE users SET email_verify_token = ?, email_verify_expires = ? WHERE id = ?', [
    verifyToken,
    verifyExpires,
    userId,
  ]);
  const circleRow = await one('SELECT circle_id FROM users WHERE id = ?', [userId]);
  const circleId = circleRow?.circle_id || '';
  const verifyUrl = `${publicBaseUrl()}/api/auth/verify-email?token=${encodeURIComponent(verifyToken)}`;
  void mailService
    .sendMail({
      to: row.email,
      subject: 'Verify your Circle email',
      text: `Hi ${row.display_name},\n\nVerify your email:\n${verifyUrl}\n\nYour Circle ID: ${circleId}`,
      html: `<p>Hi <strong>${escapeHtml(row.display_name)}</strong>,</p><p><a href="${verifyUrl}">Verify email</a></p>`,
    })
    .catch((err) => console.error('[auth] resend mail', err));
  return { ok: true };
}

function verifyAccessToken(token) {
  if (!token) return null;
  try {
    const { access } = jwtSecrets();
    const p = jwt.verify(token, access);
    if (p.scope !== 'access' || typeof p.sub !== 'string') return null;
    return p.sub;
  } catch {
    return null;
  }
}

/** Bump last_profile_active_at at most once per interval (used for “last seen” on profiles). */
const PRESENCE_TOUCH_INTERVAL_MS = 2 * 60 * 1000;

async function touchProfileLastActiveThrottled(userId) {
  const uid = String(userId || '').trim();
  if (uid.length < 8) return;
  const now = Date.now();
  await q(
    `UPDATE users SET last_profile_active_at = ?
      WHERE id = ?
        AND (
          COALESCE(last_profile_active_at, 0) = 0
          OR (? - COALESCE(last_profile_active_at, 0)) > ?
        )`,
    [now, uid, now, PRESENCE_TOUCH_INTERVAL_MS]
  );
}

async function requestPasswordReset(email) {
  const emailNorm = String(email || '').trim().toLowerCase();
  if (!emailNorm || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNorm)) {
    const e = new Error('BAD_EMAIL');
    e.code = 'BAD_EMAIL';
    throw e;
  }

  const row = await one('SELECT id, display_name, email FROM users WHERE email = ?', [emailNorm]);
  if (!row) {
    // Don't reveal if email exists - return success to prevent email enumeration
    return { ok: true, sent: false };
  }

  const now = Date.now();
  const resetToken = crypto.randomBytes(32).toString('hex');
  const resetExpires = now + 60 * 60 * 1000; // 1 hour expiry

  await q('UPDATE users SET password_reset_token = ?, password_reset_expires = ? WHERE id = ?', [
    resetToken,
    resetExpires,
    row.id,
  ]);

  const resetUrl = `${publicBaseUrl()}/reset-password?token=${encodeURIComponent(resetToken)}`;
  void mailService
    .sendMail({
      to: row.email,
      subject: 'Reset your Circle password',
      text: `Hi ${row.display_name},\n\nReset your password:\n${resetUrl}\n\nThis link expires in 1 hour. If you didn't request this, ignore this email.`,
      html: `<p>Hi <strong>${escapeHtml(row.display_name)}</strong>,</p><p><a href="${resetUrl}">Reset password</a></p><p>This link expires in 1 hour. If you didn't request this, ignore this email.</p>`,
    })
    .catch((err) => console.error('[auth] reset password mail', err));

  return { ok: true, sent: true };
}

async function resetPassword(token, newPassword) {
  const t = typeof token === 'string' ? token.trim() : '';
  if (!t) {
    const e = new Error('BAD_TOKEN');
    e.code = 'BAD_TOKEN';
    throw e;
  }

  if (!validatePasswordStrength(newPassword)) {
    const e = new Error('BAD_PASSWORD');
    e.code = 'BAD_PASSWORD';
    throw e;
  }

  const row = await one(
    'SELECT id FROM users WHERE password_reset_token = ? AND password_reset_expires IS NOT NULL AND password_reset_expires > ?',
    [t, Date.now()]
  );
  if (!row) {
    const e = new Error('BAD_TOKEN');
    e.code = 'BAD_TOKEN';
    throw e;
  }

  const newHash = await bcrypt.hash(newPassword, 10);
  await q(
    'UPDATE users SET password_hash = ?, password_reset_token = NULL, password_reset_expires = NULL WHERE id = ?',
    [newHash, row.id]
  );

  return { ok: true };
}

module.exports = {
  register,
  login,
  refresh,
  verifyEmail,
  resendVerification,
  verifyAccessToken,
  touchProfileLastActiveThrottled,
  completeLegacyAccount,
  completeOnboarding,
  updateProfile,
  updateExtendedProfile,
  getAccountCenter,
  getAccountTrustSnapshot,
  refreshAccountTrustSnapshot,
  getSavedDrops,
  updatePrivacy,
  updateNotifications,
  changeEmail,
  changePassword,
  listActiveSessions,
  logoutAllSessions,
  revokeSession,
  createQrLoginChallenge,
  redeemQrLoginChallenge,
  createDesktopQrLoginPairing,
  approveDesktopQrLoginPairing,
  pollDesktopQrLoginPairing,
  deleteAccount,
  restoreDeletedAccount,
  signAccess,
  hashRefreshToken,
  publicBaseUrl,
  requestPasswordReset,
  resetPassword,
};
