const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');
const circleSpaceService = require('./circleSpaceService');
const { allocatePrivateCircleCommunityId } = require('./privateCircleCommunityId');

const MEMBER_CAP_PRIVATE = 1000;
const UPGRADE_MEMBER_THRESHOLD = 1000;

const DEFAULT_CHANNELS = [
  { kind: 'general', title: 'General', sort: 10 },
  { kind: 'announcements', title: 'Announcements', sort: 20, locked: 1, posting: 'admins_only' },
  { kind: 'media', title: 'Media', sort: 30 },
  { kind: 'study', title: 'Study', sort: 40 },
  { kind: 'voice', title: 'Voice Lounge', sort: 50 },
  { kind: 'ai', title: 'AI Discussion', sort: 60 },
  { kind: 'events', title: 'Events', sort: 70 },
];

const ROLE_RANK = {
  owner: 100,
  co_owner: 90,
  admin: 80,
  moderator: 70,
  verified_member: 50,
  vip_member: 55,
  muted_member: 10,
};

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function slugifyTitle(title) {
  return String(title || 'circle')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'circle';
}

function parseLanguages(raw) {
  if (Array.isArray(raw)) return raw.map((x) => String(x).trim().toLowerCase()).filter(Boolean).slice(0, 8);
  return [];
}

function mapCircleRow(r, viewerRole) {
  if (!r) return null;
  let languages = [];
  try {
    languages = JSON.parse(String(r.languages_json || '[]'));
  } catch {
    languages = [];
  }
  return {
    id: String(r.id),
    communityCircleId: String(r.community_circle_id),
    ownerUserId: String(r.owner_user_id),
    title: String(r.title || 'Private Circle'),
    description: String(r.description || ''),
    iconUrl: r.icon_url ? String(r.icon_url) : null,
    bannerUrl: r.banner_url ? String(r.banner_url) : null,
    groupType: String(r.group_type || 'friend_group'),
    category: String(r.category || 'general'),
    primaryLanguage: String(r.primary_language || 'en'),
    languages,
    visibility: String(r.visibility || 'private'),
    circleKind: String(r.circle_kind || 'private'),
    ageRestriction: String(r.age_restriction || 'none'),
    aiModerationEnabled: Number(r.ai_moderation_enabled || 0) === 1,
    invitePolicy: String(r.invite_policy || 'owner_approval'),
    messagePermissions: String(r.message_permissions || 'all_members'),
    voiceRoomsEnabled: Number(r.voice_rooms_enabled || 0) === 1,
    memberCount: Number(r.member_count || 0),
    trustScore: Number(r.trust_score || 0),
    spamScore: Number(r.spam_score || 0),
    onboardingCompleted: Number(r.onboarding_completed || 0) === 1,
    upgradedCircleId: r.upgraded_circle_id ? String(r.upgraded_circle_id) : null,
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || 0),
    viewerRole: viewerRole || null,
    canUpgrade: false,
    upgradeEligible: false,
  };
}

async function getMemberRole(privateCircleId, userId) {
  const row = await one(
    `SELECT role_key FROM private_circle_members
      WHERE private_circle_id = ? AND user_id = ? LIMIT 1`,
    [privateCircleId, userId]
  );
  return row ? String(row.role_key) : null;
}

async function requireMember(privateCircleId, userId) {
  const role = await getMemberRole(privateCircleId, userId);
  if (!role) {
    const e = new Error('not_member');
    e.code = 'not_member';
    throw e;
  }
  return role;
}

async function requireRoleAtLeast(privateCircleId, userId, minRole) {
  const role = await requireMember(privateCircleId, userId);
  const need = ROLE_RANK[minRole] || 0;
  const have = ROLE_RANK[role] || 0;
  if (have < need) {
    const e = new Error('forbidden');
    e.code = 'forbidden';
    throw e;
  }
  return role;
}

async function syncMemberCount(privateCircleId) {
  const row = await one(
    `SELECT COUNT(*)::bigint AS c FROM private_circle_members WHERE private_circle_id = ?`,
    [privateCircleId]
  );
  const c = Number(row?.c || 0);
  await q('UPDATE private_circles SET member_count = ?, updated_at = ? WHERE id = ?', [c, now(), privateCircleId]);
  return c;
}

async function computeUpgradeEligibility(circleRow) {
  const memberCount = Number(circleRow.member_count || 0);
  const trust = Number(circleRow.trust_score || 0);
  const spam = Number(circleRow.spam_score || 0);
  const reports = await one(
    `SELECT COUNT(*)::bigint AS c FROM private_circle_reports
      WHERE private_circle_id = ? AND status = 'open'`,
    [circleRow.id]
  );
  const openReports = Number(reports?.c || 0);
  const memberOk = memberCount >= UPGRADE_MEMBER_THRESHOLD;
  const qualityOk = trust >= 65 && spam < 25 && openReports < 5;
  return { memberOk, qualityOk, eligible: memberOk || qualityOk };
}

/**
 * @param {string} ownerId
 * @param {object} input
 */
async function createPrivateCircle(ownerId, input) {
  const uid = String(ownerId || '').trim();
  if (uid.length < 8) {
    const e = new Error('unauthorized');
    e.code = 'unauthorized';
    throw e;
  }
  const title = String(input.title || '').trim().slice(0, 80);
  if (title.length < 2) {
    const e = new Error('bad_title');
    e.code = 'bad_title';
    throw e;
  }

  const communityCircleId = await allocatePrivateCircleCommunityId();
  const pcId = newId();
  const t = now();
  const languages = parseLanguages(input.languages);
  if (input.primaryLanguage) languages.unshift(String(input.primaryLanguage).toLowerCase());
  const uniqueLangs = [...new Set(languages.filter(Boolean))].slice(0, 8);

  const visibility =
    input.visibility === 'invite_only' || input.visibility === 'public_discoverable'
      ? input.visibility
      : 'private';

  await q(
    `INSERT INTO private_circles (
        id, community_circle_id, owner_user_id, title, description,
        icon_url, banner_url, group_type, category, primary_language, languages_json,
        visibility, circle_kind, age_restriction, ai_moderation_enabled,
        invite_policy, message_permissions, voice_rooms_enabled,
        member_count, trust_score, spam_score, onboarding_completed, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'private', ?, ?, ?, ?, ?, 1, 50, 0, 0, ?, ?)`,
    [
      pcId,
      communityCircleId,
      uid,
      title,
      String(input.description || '').trim().slice(0, 2000),
      input.iconUrl ? String(input.iconUrl) : null,
      input.bannerUrl ? String(input.bannerUrl) : null,
      String(input.groupType || 'friend_group').slice(0, 40),
      String(input.category || 'general').slice(0, 40),
      String(input.primaryLanguage || 'en').slice(0, 12),
      JSON.stringify(uniqueLangs.length ? uniqueLangs : ['en']),
      visibility,
      String(input.ageRestriction || 'none'),
      input.aiModerationEnabled === false ? 0 : 1,
      String(input.invitePolicy || 'owner_approval'),
      String(input.messagePermissions || 'all_members'),
      input.voiceRoomsEnabled === false ? 0 : 1,
      t,
      t,
    ]
  );

  await q(
    `INSERT INTO private_circle_members (private_circle_id, user_id, role_key, joined_at)
     VALUES (?, ?, 'owner', ?)`,
    [pcId, uid, t]
  );

  const channels = [];
  for (const ch of DEFAULT_CHANNELS) {
    const chatId = newId();
    const channelId = newId();
    await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, ch.title, t]);
    await messageService.addMember(chatId, uid);
    await q(
      `INSERT INTO private_circle_channels (
          id, private_circle_id, chat_id, channel_kind, title, sort_order,
          is_locked, slow_mode_seconds, posting_permission, created_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [
        channelId,
        pcId,
        chatId,
        ch.kind,
        ch.title,
        ch.sort,
        ch.locked ? 1 : 0,
        ch.posting || 'all_members',
        t,
      ]
    );
    channels.push({
      id: channelId,
      chatId,
      channelKind: ch.kind,
      title: ch.title,
      sortOrder: ch.sort,
    });
  }

  const inviteCode = `${slugifyTitle(title)}-${communityCircleId.slice(-4).toLowerCase()}`;
  await q(
    `INSERT INTO private_circle_invites (
        id, private_circle_id, invite_code, created_by_user_id, max_uses, use_count, expires_at, created_at
      ) VALUES (?, ?, ?, ?, NULL, 0, NULL, ?)`,
    [newId(), pcId, inviteCode, uid, t]
  );

  const modTeamChat = newId();
  await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [modTeamChat, 'Moderation Team', t]);
  await messageService.addMember(modTeamChat, uid);
  const modTeamId = newId();
  await q(
    `INSERT INTO private_circle_teams (id, private_circle_id, name, team_kind, internal_chat_id, created_at)
     VALUES (?, ?, 'Moderation', 'moderation', ?, ?)`,
    [modTeamId, pcId, modTeamChat, t]
  );
  await q(
    `INSERT INTO private_circle_team_members (team_id, user_id, role_label, joined_at) VALUES (?, ?, 'lead', ?)`,
    [modTeamId, uid, t]
  );

  const general = channels.find((c) => c.channelKind === 'general') || channels[0];
  return {
    privateCircleId: pcId,
    communityCircleId,
    generalChannelId: general.id,
    generalChatId: general.chatId,
    channels,
    defaultInviteCode: inviteCode,
  };
}

async function listPrivateCirclesForUser(userId, { limit = 40 } = {}) {
  const uid = String(userId || '').trim();
  if (uid.length < 8) return [];
  const lim = Math.min(80, Math.max(1, Number(limit) || 40));
  const rows = await many(
    `SELECT pc.*, pcm.role_key,
            (
              SELECT pcc.chat_id FROM private_circle_channels pcc
               WHERE pcc.private_circle_id = pc.id AND pcc.channel_kind = 'general'
               LIMIT 1
            ) AS general_chat_id,
            GREATEST(
              pc.updated_at,
              COALESCE((
                SELECT MAX(m.created_at) FROM messages m
                 JOIN private_circle_channels pcc ON pcc.chat_id = m.chat_id
                 WHERE pcc.private_circle_id = pc.id AND m.deleted_at IS NULL
              ), 0)
            )::bigint AS last_activity_at
       FROM private_circles pc
       JOIN private_circle_members pcm ON pcm.private_circle_id = pc.id AND pcm.user_id = ?
      WHERE pc.id <> 'circle-official-channel'
      ORDER BY last_activity_at DESC
      LIMIT ?`,
    [uid, lim]
  );
  return rows.map((r) => {
    const mapped = mapCircleRow(r, String(r.role_key));
    return {
      ...mapped,
      generalChatId: r.general_chat_id ? String(r.general_chat_id) : null,
      lastActivityAt: Number(r.last_activity_at || 0),
    };
  });
}

async function joinPublicPrivateCircle(userId, privateCircleId) {
  const uid = String(userId || '').trim();
  const pcId = String(privateCircleId || '').trim();
  const row = await one(
    `SELECT visibility, circle_kind, member_count FROM private_circles WHERE id = ? LIMIT 1`,
    [pcId]
  );
  if (!row || (row.visibility !== 'public_discoverable' && row.circle_kind !== 'public')) {
    const e = new Error('not_public');
    e.code = 'not_public';
    throw e;
  }
  const existing = await getMemberRole(pcId, uid);
  if (existing) return { privateCircleId: pcId, alreadyMember: true };
  if (Number(row.member_count || 0) >= MEMBER_CAP_PRIVATE) {
    const e = new Error('member_cap');
    e.code = 'member_cap';
    throw e;
  }
  const t = now();
  await q(
    `INSERT INTO private_circle_members (private_circle_id, user_id, role_key, joined_at)
     VALUES (?, ?, 'verified_member', ?)`,
    [pcId, uid, t]
  );
  const channelRows = await many(
    'SELECT chat_id FROM private_circle_channels WHERE private_circle_id = ?',
    [pcId]
  );
  for (const ch of channelRows) {
    await messageService.addMember(String(ch.chat_id), uid);
  }
  await syncMemberCount(pcId);
  return { privateCircleId: pcId, alreadyMember: false };
}

async function discoverPublicCircles(viewerUserId, { limit = 24, search = '', language = '', category = '' } = {}) {
  const uid = String(viewerUserId || '').trim();
  const lim = Math.min(60, Math.max(1, Number(limit) || 24));
  const params = [];
  let where = `pc.circle_kind = 'public' AND pc.visibility = 'public_discoverable'`;
  if (search && String(search).trim()) {
    where += ` AND (LOWER(pc.title) LIKE ? OR LOWER(pc.description) LIKE ?)`;
    const qv = `%${String(search).trim().toLowerCase()}%`;
    params.push(qv, qv);
  }
  if (language && String(language).trim()) {
    where += ` AND (pc.primary_language = ? OR pc.languages_json LIKE ?)`;
    const lang = String(language).trim().toLowerCase();
    params.push(lang, `%${lang}%`);
  }
  if (category && String(category).trim()) {
    where += ` AND pc.category = ?`;
    params.push(String(category).trim().toLowerCase());
  }
  params.push(lim);
  const memberJoin =
    uid.length >= 8
      ? `, EXISTS (
          SELECT 1 FROM private_circle_members pcm
           WHERE pcm.private_circle_id = pc.id AND pcm.user_id = ?
        ) AS is_member`
      : ', 0 AS is_member';
  if (uid.length >= 8) params.unshift(uid);
  const rows = await many(
    `SELECT pc.*${memberJoin}
            FROM private_circles pc
      WHERE ${where}
      ORDER BY pc.member_count DESC, pc.trust_score DESC, pc.updated_at DESC
      LIMIT ?`,
    uid.length >= 8 ? [uid, ...params] : params
  );
  return rows.map((r) => {
    const mapped = mapCircleRow(r, null);
    mapped.isMember = Number(r.is_member || 0) === 1;
    return mapped;
  });
}

async function getPrivateCircleContext(viewerUserId, privateCircleId) {
  const uid = String(viewerUserId || '').trim();
  const pcId = String(privateCircleId || '').trim();
  if (!pcId) return null;
  const row = await one('SELECT * FROM private_circles WHERE id = ? LIMIT 1', [pcId]);
  if (!row) return null;
  const role = uid.length >= 8 ? await getMemberRole(pcId, uid) : null;
  const mapped = mapCircleRow(row, role);
  const elig = await computeUpgradeEligibility(row);
  mapped.upgradeEligible = elig.eligible;
  mapped.canUpgrade = Boolean(role === 'owner' || role === 'co_owner') && row.circle_kind === 'private' && elig.eligible;
  mapped.isMember = Boolean(role);
  const channels = await listChannels(pcId, uid);
  mapped.channels = channels;
  return mapped;
}

async function listChannels(privateCircleId, viewerUserId) {
  const rows = await many(
    `SELECT id, chat_id, channel_kind, title, sort_order, is_locked, slow_mode_seconds, posting_permission
       FROM private_circle_channels
      WHERE private_circle_id = ?
      ORDER BY sort_order ASC, title ASC`,
    [privateCircleId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    chatId: String(r.chat_id),
    channelKind: String(r.channel_kind),
    title: String(r.title),
    sortOrder: Number(r.sort_order || 0),
    isLocked: Number(r.is_locked || 0) === 1,
    slowModeSeconds: Number(r.slow_mode_seconds || 0),
    postingPermission: String(r.posting_permission || 'all_members'),
    canPost: true,
  }));
}

async function listMembers(viewerUserId, privateCircleId) {
  await requireMember(privateCircleId, viewerUserId);
  const rows = await many(
    `SELECT u.id AS user_id,
            COALESCE(NULLIF(TRIM(u.display_name), ''), 'Member') AS display_name,
            NULLIF(TRIM(u.circle_id), '') AS circle_id,
            u.avatar_url,
            pcm.role_key,
            pcm.joined_at,
            pcm.muted_until,
            pcm.restricted_until
       FROM private_circle_members pcm
       JOIN users u ON u.id = pcm.user_id
      WHERE pcm.private_circle_id = ?
      ORDER BY pcm.role_key DESC, LOWER(display_name) ASC`,
    [privateCircleId]
  );
  return rows.map((r) => ({
    userId: String(r.user_id),
    displayName: String(r.display_name),
    circleId: r.circle_id ? String(r.circle_id) : null,
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    roleKey: String(r.role_key),
    joinedAt: Number(r.joined_at || 0),
    mutedUntil: r.muted_until ? Number(r.muted_until) : null,
    restrictedUntil: r.restricted_until ? Number(r.restricted_until) : null,
  }));
}

async function joinByInviteCode(userId, inviteCodeRaw) {
  const uid = String(userId || '').trim();
  const code = String(inviteCodeRaw || '').trim();
  if (!code) {
    const e = new Error('bad_invite');
    e.code = 'bad_invite';
    throw e;
  }
  const inv = await one(
    `SELECT i.*, pc.member_count, pc.invite_policy
       FROM private_circle_invites i
       JOIN private_circles pc ON pc.id = i.private_circle_id
      WHERE LOWER(i.invite_code) = LOWER(?)
      LIMIT 1`,
    [code]
  );
  if (!inv) {
    const e = new Error('invite_not_found');
    e.code = 'invite_not_found';
    throw e;
  }
  if (inv.expires_at && Number(inv.expires_at) < now()) {
    const e = new Error('invite_expired');
    e.code = 'invite_expired';
    throw e;
  }
  if (inv.max_uses != null && Number(inv.use_count || 0) >= Number(inv.max_uses)) {
    const e = new Error('invite_exhausted');
    e.code = 'invite_exhausted';
    throw e;
  }
  const pcId = String(inv.private_circle_id);
  const existing = await getMemberRole(pcId, uid);
  if (existing) return { privateCircleId: pcId, alreadyMember: true };
  const count = Number(inv.member_count || 0);
  if (count >= MEMBER_CAP_PRIVATE) {
    const e = new Error('member_cap');
    e.code = 'member_cap';
    throw e;
  }
  const t = now();
  await q(
    `INSERT INTO private_circle_members (private_circle_id, user_id, role_key, joined_at)
     VALUES (?, ?, 'verified_member', ?)`,
    [pcId, uid, t]
  );
  const channelRows = await many(
    'SELECT chat_id FROM private_circle_channels WHERE private_circle_id = ?',
    [pcId]
  );
  for (const ch of channelRows) {
    await messageService.addMember(String(ch.chat_id), uid);
  }
  await q('UPDATE private_circle_invites SET use_count = use_count + 1 WHERE id = ?', [String(inv.id)]);
  await syncMemberCount(pcId);
  return { privateCircleId: pcId, alreadyMember: false };
}

async function leavePrivateCircle(userId, privateCircleId) {
  const uid = String(userId || '').trim();
  const role = await getMemberRole(privateCircleId, uid);
  if (!role) {
    const e = new Error('not_member');
    e.code = 'not_member';
    throw e;
  }
  if (role === 'owner') {
    const e = new Error('owner_cannot_leave');
    e.code = 'owner_cannot_leave';
    throw e;
  }
  await q('DELETE FROM private_circle_members WHERE private_circle_id = ? AND user_id = ?', [
    privateCircleId,
    uid,
  ]);
  const chats = await many(
    'SELECT chat_id FROM private_circle_channels WHERE private_circle_id = ?',
    [privateCircleId]
  );
  for (const c of chats) {
    await q('DELETE FROM chat_members WHERE chat_id = ? AND user_id = ?', [String(c.chat_id), uid]);
  }
  await syncMemberCount(privateCircleId);
  return { ok: true };
}

async function applyUpgrade(userId, privateCircleId) {
  await requireRoleAtLeast(privateCircleId, userId, 'owner');
  const row = await one('SELECT * FROM private_circles WHERE id = ? LIMIT 1', [privateCircleId]);
  if (!row || row.circle_kind === 'public') {
    const e = new Error('already_public');
    e.code = 'already_public';
    throw e;
  }
  const elig = await computeUpgradeEligibility(row);
  if (!elig.eligible) {
    const e = new Error('not_eligible');
    e.code = 'not_eligible';
    throw e;
  }
  const pending = await one(
    `SELECT id FROM private_circle_upgrade_applications
      WHERE private_circle_id = ? AND status = 'pending' LIMIT 1`,
    [privateCircleId]
  );
  if (pending) {
    const e = new Error('pending_application');
    e.code = 'pending_application';
    throw e;
  }
  const openReports = await one(
    `SELECT COUNT(*)::bigint AS c FROM private_circle_reports WHERE private_circle_id = ? AND status = 'open'`,
    [privateCircleId]
  );
  const activityRow = await one(
    `SELECT COUNT(*)::bigint AS c FROM messages m
       JOIN private_circle_channels pcc ON pcc.chat_id = m.chat_id
      WHERE pcc.private_circle_id = ? AND m.created_at > ? AND m.deleted_at IS NULL`,
    [privateCircleId, now() - 7 * 24 * 60 * 60 * 1000]
  );
  const trust = Number(row.trust_score || 50);
  const moderationScore = Math.max(0, 100 - Number(openReports?.c || 0) * 8);
  const activityScore = Math.min(100, Number(activityRow?.c || 0));
  const appId = newId();
  const t = now();
  await q(
    `INSERT INTO private_circle_upgrade_applications (
        id, private_circle_id, applicant_user_id, status,
        trust_score, moderation_score, activity_score, created_at
      ) VALUES (?, ?, ?, 'pending', ?, ?, ?, ?)`,
    [appId, privateCircleId, userId, trust, moderationScore, activityScore, t]
  );
  return { applicationId: appId, status: 'pending' };
}

async function listEvents(privateCircleId, viewerUserId) {
  await requireMember(privateCircleId, viewerUserId);
  const rows = await many(
    `SELECT id, title, description, starts_at, ends_at, channel_id, created_by_user_id, created_at
       FROM private_circle_events
      WHERE private_circle_id = ?
      ORDER BY starts_at ASC
      LIMIT 80`,
    [privateCircleId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title),
    description: String(r.description || ''),
    startsAt: Number(r.starts_at),
    endsAt: r.ends_at ? Number(r.ends_at) : null,
    channelId: r.channel_id ? String(r.channel_id) : null,
    createdByUserId: r.created_by_user_id ? String(r.created_by_user_id) : null,
    createdAt: Number(r.created_at || 0),
  }));
}

async function createEvent(actorUserId, privateCircleId, body, io) {
  await requireRoleAtLeast(privateCircleId, actorUserId, 'moderator');
  const title = String(body.title || '').trim().slice(0, 120);
  if (title.length < 2) {
    const e = new Error('bad_title');
    e.code = 'bad_title';
    throw e;
  }
  const id = newId();
  const t = now();
  await q(
    `INSERT INTO private_circle_events (
        id, private_circle_id, title, description, starts_at, ends_at, channel_id, created_by_user_id, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      privateCircleId,
      title,
      String(body.description || '').trim().slice(0, 4000),
      Number(body.startsAt) || t + 3600000,
      body.endsAt ? Number(body.endsAt) : null,
      body.channelId ? String(body.channelId) : null,
      actorUserId,
      t,
    ]
  );
  if (io) {
    const notify = require('./privateCircleNotify');
    void notify.notifyPrivateCircleEvent(io, privateCircleId, id, actorUserId).catch(() => {});
  }
  return { eventId: id };
}

async function listNotes(privateCircleId, viewerUserId) {
  await requireMember(privateCircleId, viewerUserId);
  const rows = await many(
    `SELECT n.id, n.title, n.body, n.is_pinned, n.created_at, n.updated_at,
            u.display_name AS author_name
       FROM private_circle_notes n
       JOIN users u ON u.id = n.author_user_id
      WHERE n.private_circle_id = ?
      ORDER BY n.is_pinned DESC, n.updated_at DESC
      LIMIT 100`,
    [privateCircleId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    title: String(r.title || ''),
    body: String(r.body || ''),
    isPinned: Number(r.is_pinned || 0) === 1,
    authorName: String(r.author_name || 'Member'),
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
  }));
}

async function createNote(actorUserId, privateCircleId, { title, body }) {
  await requireMember(privateCircleId, actorUserId);
  const id = newId();
  const t = now();
  await q(
    `INSERT INTO private_circle_notes (id, private_circle_id, author_user_id, title, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, privateCircleId, actorUserId, String(title || '').slice(0, 120), String(body || '').slice(0, 12000), t, t]
  );
  return { noteId: id };
}

async function listTeams(privateCircleId, viewerUserId) {
  await requireMember(privateCircleId, viewerUserId);
  const rows = await many(
    `SELECT id, name, team_kind, internal_chat_id, created_at
       FROM private_circle_teams WHERE private_circle_id = ?
      ORDER BY created_at ASC`,
    [privateCircleId]
  );
  return rows.map((r) => ({
    id: String(r.id),
    name: String(r.name),
    teamKind: String(r.team_kind),
    internalChatId: r.internal_chat_id ? String(r.internal_chat_id) : null,
    createdAt: Number(r.created_at),
  }));
}

async function submitReport(reporterUserId, privateCircleId, { targetUserId, messageId, reason }) {
  await requireMember(privateCircleId, reporterUserId);
  const id = newId();
  await q(
    `INSERT INTO private_circle_reports (
        id, private_circle_id, reporter_user_id, target_user_id, message_id, reason, status, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, 'open', ?)`,
    [
      id,
      privateCircleId,
      reporterUserId,
      targetUserId ? String(targetUserId) : null,
      messageId ? String(messageId) : null,
      String(reason || 'unspecified').slice(0, 2000),
      now(),
    ]
  );
  return { reportId: id };
}

async function moderateMember(actorUserId, privateCircleId, targetUserId, action, opts = {}) {
  await requireRoleAtLeast(privateCircleId, actorUserId, 'moderator');
  const targetRole = await getMemberRole(privateCircleId, targetUserId);
  if (!targetRole) {
    const e = new Error('target_not_found');
    e.code = 'target_not_found';
    throw e;
  }
  const actorRole = await getMemberRole(privateCircleId, actorUserId);
  if ((ROLE_RANK[targetRole] || 0) >= (ROLE_RANK[actorRole] || 0)) {
    const e = new Error('forbidden');
    e.code = 'forbidden';
    throw e;
  }
  const t = now();
  if (action === 'mute') {
    const until = t + (Number(opts.durationMinutes) || 60) * 60 * 1000;
    await q(
      `UPDATE private_circle_members SET role_key = 'muted_member', muted_until = ? WHERE private_circle_id = ? AND user_id = ?`,
      [until, privateCircleId, targetUserId]
    );
    return { mutedUntil: until };
  }
  if (action === 'warn') {
    await q(
      `UPDATE private_circle_members SET warn_count = warn_count + 1 WHERE private_circle_id = ? AND user_id = ?`,
      [privateCircleId, targetUserId]
    );
    return { ok: true };
  }
  if (action === 'remove') {
    await q('DELETE FROM private_circle_members WHERE private_circle_id = ? AND user_id = ?', [
      privateCircleId,
      targetUserId,
    ]);
    await syncMemberCount(privateCircleId);
    return { removed: true };
  }
  const e = new Error('bad_action');
  e.code = 'bad_action';
  throw e;
}

async function completeOnboarding(userId, privateCircleId) {
  await requireRoleAtLeast(privateCircleId, userId, 'admin');
  await q('UPDATE private_circles SET onboarding_completed = 1, updated_at = ? WHERE id = ?', [
    now(),
    privateCircleId,
  ]);
  return { ok: true };
}

async function reorderChannels(actorUserId, privateCircleId, order) {
  await requireRoleAtLeast(privateCircleId, actorUserId, 'admin');
  const items = Array.isArray(order) ? order : [];
  for (const item of items) {
    const cid = String(item?.id || item?.channelId || '').trim();
    const sort = Number(item?.sortOrder ?? item?.sort_order ?? 100);
    if (!cid) continue;
    await q(
      `UPDATE private_circle_channels SET sort_order = ? WHERE id = ? AND private_circle_id = ?`,
      [sort, cid, privateCircleId]
    );
  }
  return { ok: true };
}

async function updateChannel(actorUserId, privateCircleId, channelId, patch) {
  await requireRoleAtLeast(privateCircleId, actorUserId, 'admin');
  const ch = await one(
    `SELECT id FROM private_circle_channels WHERE id = ? AND private_circle_id = ? LIMIT 1`,
    [channelId, privateCircleId]
  );
  if (!ch) {
    const e = new Error('not_found');
    e.code = 'not_found';
    throw e;
  }
  if (patch.title != null) {
    const ttl = String(patch.title).trim().slice(0, 80);
    await q(`UPDATE private_circle_channels SET title = ? WHERE id = ?`, [ttl, channelId]);
    const chatRow = await one(`SELECT chat_id FROM private_circle_channels WHERE id = ?`, [channelId]);
    if (chatRow?.chat_id) await q(`UPDATE chats SET title = ? WHERE id = ?`, [ttl, String(chatRow.chat_id)]);
  }
  if (patch.isLocked != null) {
    await q(`UPDATE private_circle_channels SET is_locked = ? WHERE id = ?`, [patch.isLocked ? 1 : 0, channelId]);
  }
  if (patch.slowModeSeconds != null) {
    await q(`UPDATE private_circle_channels SET slow_mode_seconds = ? WHERE id = ?`, [
      Math.max(0, Math.min(3600, Number(patch.slowModeSeconds) || 0)),
      channelId,
    ]);
  }
  if (patch.postingPermission != null) {
    await q(`UPDATE private_circle_channels SET posting_permission = ? WHERE id = ?`, [
      String(patch.postingPermission).slice(0, 40),
      channelId,
    ]);
  }
  return { ok: true };
}

async function setMemberRole(actorUserId, privateCircleId, targetUserId, roleKey) {
  await requireRoleAtLeast(privateCircleId, actorUserId, 'admin');
  const allowed = new Set([
    'co_owner',
    'admin',
    'moderator',
    'verified_member',
    'vip_member',
    'muted_member',
  ]);
  const rk = String(roleKey || '').trim();
  if (!allowed.has(rk)) {
    const e = new Error('bad_role');
    e.code = 'bad_role';
    throw e;
  }
  const targetRole = await getMemberRole(privateCircleId, targetUserId);
  if (!targetRole) {
    const e = new Error('target_not_found');
    e.code = 'target_not_found';
    throw e;
  }
  if (targetRole === 'owner') {
    const e = new Error('forbidden');
    e.code = 'forbidden';
    throw e;
  }
  await q(
    `UPDATE private_circle_members SET role_key = ? WHERE private_circle_id = ? AND user_id = ?`,
    [rk, privateCircleId, targetUserId]
  );
  return { roleKey: rk };
}

async function listMedia(privateCircleId, viewerUserId, { limit = 60 } = {}) {
  await requireMember(privateCircleId, viewerUserId);
  const lim = Math.min(120, Math.max(1, Number(limit) || 60));
  const rows = await many(
    `SELECT m.id AS message_id, m.chat_id, m.type, m.media_url, m.thumb_url, m.created_at,
            pcc.title AS channel_title, pcc.channel_kind
       FROM messages m
       JOIN private_circle_channels pcc ON pcc.chat_id = m.chat_id
      WHERE pcc.private_circle_id = ?
        AND m.deleted_at IS NULL
        AND m.type IN ('image', 'video')
        AND m.media_url IS NOT NULL
      ORDER BY m.created_at DESC
      LIMIT ?`,
    [privateCircleId, lim]
  );
  return rows.map((r) => ({
    messageId: String(r.message_id),
    chatId: String(r.chat_id),
    type: String(r.type),
    mediaUrl: String(r.media_url),
    thumbUrl: r.thumb_url ? String(r.thumb_url) : null,
    createdAt: Number(r.created_at || 0),
    channelTitle: String(r.channel_title || ''),
    channelKind: String(r.channel_kind || ''),
  }));
}

async function listUpgradeApplicationsAdmin({ status = 'pending', limit = 50 } = {}) {
  const st = String(status || 'pending');
  const lim = Math.min(100, Math.max(1, Number(limit) || 50));
  const rows = await many(
    `SELECT a.*, pc.title AS circle_title, pc.community_circle_id, pc.member_count,
            u.display_name AS applicant_name
       FROM private_circle_upgrade_applications a
       JOIN private_circles pc ON pc.id = a.private_circle_id
       JOIN users u ON u.id = a.applicant_user_id
      WHERE a.status = ?
      ORDER BY a.created_at DESC
      LIMIT ?`,
    [st, lim]
  );
  return rows.map((r) => ({
    id: String(r.id),
    privateCircleId: String(r.private_circle_id),
    applicantUserId: String(r.applicant_user_id),
    applicantName: String(r.applicant_name || 'Owner'),
    circleTitle: String(r.circle_title || ''),
    communityCircleId: String(r.community_circle_id || ''),
    memberCount: Number(r.member_count || 0),
    status: String(r.status),
    trustScore: Number(r.trust_score || 0),
    moderationScore: Number(r.moderation_score || 0),
    activityScore: Number(r.activity_score || 0),
    reviewNotes: r.review_notes ? String(r.review_notes) : null,
    createdAt: Number(r.created_at || 0),
    reviewedAt: r.reviewed_at ? Number(r.reviewed_at) : null,
  }));
}

async function reviewUpgradeApplication(adminUserId, applicationId, { approve, notes } = {}) {
  const app = await one(
    `SELECT a.*, pc.title, pc.description, pc.icon_url, pc.banner_url, pc.member_count,
            pc.owner_user_id, pc.age_restriction
       FROM private_circle_upgrade_applications a
       JOIN private_circles pc ON pc.id = a.private_circle_id
      WHERE a.id = ? LIMIT 1`,
    [applicationId]
  );
  if (!app || app.status !== 'pending') {
    const e = new Error('not_found');
    e.code = 'not_found';
    throw e;
  }
  const t = now();
  const pcId = String(app.private_circle_id);
  if (approve) {
    const slugBase = slugifyTitle(app.title) || `pc-${pcId.slice(0, 8)}`;
    let slug = slugBase;
    let guard = 0;
    while (guard < 20) {
      const hit = await one(`SELECT 1 AS ok FROM circles WHERE slug = ? LIMIT 1`, [slug]);
      if (!hit) break;
      slug = `${slugBase}-${++guard}`;
    }
    const publicCircleId = newId();
    const general = await one(
      `SELECT chat_id FROM private_circle_channels WHERE private_circle_id = ? AND channel_kind = 'general' LIMIT 1`,
      [pcId]
    );
    const chatId = general?.chat_id ? String(general.chat_id) : newId();
    if (!general?.chat_id) {
      await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, String(app.title), t]);
    }
    await q(
      `INSERT INTO circles (id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at)
       VALUES (?, ?, ?, ?, 500, ?, ?, '', ?, ?)`,
      [
        publicCircleId,
        slug,
        String(app.title || 'Circle'),
        chatId,
        app.icon_url || null,
        app.banner_url || null,
        Number(app.member_count || 1),
        t,
      ]
    );
    await q(
      `UPDATE private_circles SET circle_kind = 'public', visibility = 'public_discoverable',
              upgraded_circle_id = ?, updated_at = ? WHERE id = ?`,
      [publicCircleId, t, pcId]
    );
    await q(
      `UPDATE private_circle_upgrade_applications SET status = 'approved', review_notes = ?, reviewed_at = ? WHERE id = ?`,
      [notes ? String(notes).slice(0, 2000) : null, t, applicationId]
    );
    try {
      const circleRegistryService = require('./circleRegistryService');
      await circleRegistryService.ensureRegistryForCircle(publicCircleId, {
        ownerUserId: app.owner_user_id,
        ageRestriction: app.age_restriction,
      });
      await circleRegistryService.issueCertificate({
        circleId: publicCircleId,
        status: 'approved',
        actorUserId: adminUserId,
        reviewNotes: notes,
      });
      await circleRegistryService.bindOwnerAsAdmin(
        publicCircleId,
        app.owner_user_id,
        adminUserId
      );
    } catch (regErr) {
      console.error('[privateCircle upgrade registry]', regErr);
    }
    return { status: 'approved', publicCircleId, slug };
  }
  await q(
    `UPDATE private_circle_upgrade_applications SET status = 'rejected', review_notes = ?, reviewed_at = ? WHERE id = ?`,
    [notes ? String(notes).slice(0, 2000) : null, t, applicationId]
  );
  return { status: 'rejected' };
}

async function startPrivateCircleVoiceRoom(hostUserId, privateCircleId, { kind = 'voice', title } = {}, io) {
  const uid = String(hostUserId || '').trim();
  await requireMember(privateCircleId, uid);
  const pc = await one(
    'SELECT voice_rooms_enabled, title FROM private_circles WHERE id = ? LIMIT 1',
    [privateCircleId]
  );
  if (!pc || Number(pc.voice_rooms_enabled || 0) !== 1) {
    const e = new Error('voice_disabled');
    e.code = 'voice_disabled';
    throw e;
  }
  const general = await one(
    `SELECT chat_id FROM private_circle_channels WHERE private_circle_id = ? AND channel_kind = 'voice' LIMIT 1`,
    [privateCircleId]
  );
  const chatId = general?.chat_id ? String(general.chat_id) : null;
  if (!chatId) {
    const e = new Error('no_voice_channel');
    e.code = 'no_voice_channel';
    throw e;
  }
  const roomKind = kind === 'video' ? 'video' : 'voice';
  const existing = await one(
    `SELECT id FROM voice_rooms WHERE private_circle_id = ? AND kind = ? AND ended_at IS NULL LIMIT 1`,
    [privateCircleId, roomKind]
  );
  if (existing) return { roomId: String(existing.id), alreadyActive: true };
  const roomId = newId();
  const t = now();
  const roomTitle = String(title || pc.title || 'Voice Room').slice(0, 80);
  await q(
    `INSERT INTO voice_rooms (id, circle_id, private_circle_id, chat_id, host_user_id, title, kind, started_at)
     VALUES (?, NULL, ?, ?, ?, ?, ?, ?)`,
    [roomId, privateCircleId, chatId, uid, roomTitle, roomKind, t]
  );
  if (io && !existing) {
    const notify = require('./privateCircleNotify');
    void notify.notifyPrivateCircleVoiceStarted(io, privateCircleId, roomId, uid).catch(() => {});
  }
  return { roomId, alreadyActive: false };
}

module.exports = {
  MEMBER_CAP_PRIVATE,
  createPrivateCircle,
  listPrivateCirclesForUser,
  joinPublicPrivateCircle,
  discoverPublicCircles,
  getPrivateCircleContext,
  listChannels,
  listMembers,
  joinByInviteCode,
  leavePrivateCircle,
  applyUpgrade,
  listEvents,
  createEvent,
  listNotes,
  createNote,
  listTeams,
  submitReport,
  moderateMember,
  completeOnboarding,
  startPrivateCircleVoiceRoom,
  getMemberRole,
  reorderChannels,
  updateChannel,
  setMemberRole,
  listMedia,
  listUpgradeApplicationsAdmin,
  reviewUpgradeApplication,
};
