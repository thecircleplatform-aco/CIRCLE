const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');

async function seedCircles() {
  await messageService.ensureDefaultChat();
  const now = Date.now();
  await q(
    `INSERT INTO circles (id, slug, title, chat_id, sort_order, icon_url, banner_url, rules_text, member_count, created_at)
     VALUES ('main', 'main', 'Circle Live', ?, 0, NULL, NULL, NULL, 0, ?)
     ON CONFLICT (id) DO UPDATE SET
      slug = EXCLUDED.slug,
      title = EXCLUDED.title,
      chat_id = EXCLUDED.chat_id,
      sort_order = EXCLUDED.sort_order`,
    [messageService.DEFAULT_CHAT_ID, now]
  );

  const seeds = [
    { id: 'ai', slug: 'ai', title: 'AI Circle', sortOrder: 1 },
    { id: 'crypto', slug: 'crypto', title: 'Crypto Circle', sortOrder: 2 },
    { id: 'gaming', slug: 'gaming', title: 'Gaming Circle', sortOrder: 3 },
    { id: 'music', slug: 'music', title: 'Music Circle', sortOrder: 4 },
    { id: 'movies', slug: 'movies', title: 'Movies Circle', sortOrder: 5 },
    { id: 'football', slug: 'football', title: 'Football Circle', sortOrder: 6 },
    { id: 'startups', slug: 'startups', title: 'Startups Circle', sortOrder: 7 },
    { id: 'fitness', slug: 'fitness', title: 'Fitness Circle', sortOrder: 8 },
    { id: 'study', slug: 'study', title: 'Study Circle', sortOrder: 9 },
    { id: 'citylife', slug: 'citylife', title: 'City Life Circle', sortOrder: 10 },
  ];

  for (const s of seeds) {
    const chatId = `circle-${s.id}`;
    await q(
      `INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET title = EXCLUDED.title`,
      [chatId, s.title, now]
    );
    await q(
      `INSERT INTO circles (id, slug, title, chat_id, sort_order, member_count, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?)
       ON CONFLICT (id) DO UPDATE SET
        slug = EXCLUDED.slug,
        title = EXCLUDED.title,
        chat_id = EXCLUDED.chat_id,
        sort_order = EXCLUDED.sort_order`,
      [s.id, s.slug, s.title, chatId, s.sortOrder, now]
    );
  }

  await syncAllCircleMemberCounts();
}

async function syncCircleMemberCount(chatId, circleId) {
  const countRow = await one(
    `SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?`,
    [chatId]
  );
  const n = Number(countRow?.c ?? 0);
  await q('UPDATE circles SET member_count = ? WHERE id = ?', [n, circleId]);
}

async function syncAllCircleMemberCounts() {
  const rows = await many('SELECT id, chat_id FROM circles', []);
  for (const r of rows) {
    await syncCircleMemberCount(r.chat_id, r.id);
  }
}

async function getCircleRow(circleIdRaw) {
  const key = String(circleIdRaw || '').trim();
  if (!key) return null;
  return one('SELECT * FROM circles WHERE id = ? OR slug = ? LIMIT 1', [key, key]);
}

async function getCircleContext(circleIdRaw, userId) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const chatId = row.chat_id;
  const member = await messageService.isMember(userId, chatId);
  const countRow = await one(
    `SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?`,
    [chatId]
  );
  const memberCount = Number(countRow?.c ?? 0);
  return {
    circleId: row.id,
    slug: row.slug,
    chatId,
    title: row.title,
    memberCount,
    isMember: member,
    iconUrl: row.icon_url || null,
    bannerUrl: row.banner_url || null,
    rulesText: row.rules_text || null,
  };
}

async function listDiscoverCircles(userId, { limit = 10, search = '' } = {}) {
  const lim = Math.min(50, Math.max(1, Number(limit) || 10));
  const needle = String(search || '').trim().toLowerCase();
  const unreadSql = `
                CASE WHEN EXISTS (
                  SELECT 1 FROM chat_members cm0
                  WHERE cm0.chat_id = c.chat_id AND cm0.user_id = ?
                ) THEN (
                  SELECT COUNT(*)::bigint FROM messages m2
                  WHERE m2.chat_id = c.chat_id
                    AND m2.deleted_at IS NULL
                    AND m2.sender_id <> ?
                    AND m2.created_at > COALESCE(
                      (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
                         FROM chat_members cm
                        WHERE cm.chat_id = c.chat_id AND cm.user_id = ? LIMIT 1),
                      0
                    )
                ) ELSE 0 END AS unread_count`;
  const rows = needle
    ? await many(
        `SELECT c.*,
                EXISTS (
                  SELECT 1 FROM chat_members cm
                  WHERE cm.chat_id = c.chat_id AND cm.user_id = ?
                ) AS is_member,
                COALESCE(MAX(m.created_at), c.created_at)::bigint AS last_activity_at,
                ${unreadSql}
           FROM circles c
           LEFT JOIN messages m
             ON m.chat_id = c.chat_id
            AND m.deleted_at IS NULL
          WHERE c.id <> 'main'
            AND (LOWER(c.title) LIKE ? OR LOWER(c.slug) LIKE ?)
          GROUP BY c.id
          ORDER BY COALESCE(MAX(m.created_at), c.created_at) DESC, c.member_count DESC, c.title ASC
          LIMIT ?`,
        [userId, `%${needle}%`, `%${needle}%`, userId, userId, userId, lim]
      )
    : await many(
        `SELECT c.*,
                EXISTS (
                  SELECT 1 FROM chat_members cm
                  WHERE cm.chat_id = c.chat_id AND cm.user_id = ?
                ) AS is_member,
                COALESCE(MAX(m.created_at), c.created_at)::bigint AS last_activity_at,
                ${unreadSql}
           FROM circles c
           LEFT JOIN messages m
             ON m.chat_id = c.chat_id
            AND m.deleted_at IS NULL
          WHERE c.id <> 'main'
          GROUP BY c.id
          ORDER BY COALESCE(MAX(m.created_at), c.created_at) DESC, c.member_count DESC, c.title ASC
          LIMIT ?`,
        [userId, userId, userId, userId, lim]
      );
  return rows.map((r) => ({
    circleId: r.id,
    slug: r.slug,
    title: r.title,
    chatId: r.chat_id,
    memberCount: Number(r.member_count || 0),
    lastActivityAt: Number(r.last_activity_at || 0),
    isMember: Boolean(r.is_member),
    unreadCount: Number(r.unread_count || 0),
    iconUrl: r.icon_url || null,
    bannerUrl: r.banner_url || null,
    rulesText: r.rules_text || null,
  }));
}

async function joinCircle(userId, circleIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (await messageService.isMember(userId, row.chat_id)) {
    return { ok: true, alreadyMember: true, chatId: row.chat_id };
  }
  await messageService.addMember(row.chat_id, userId);
  await syncCircleMemberCount(row.chat_id, row.id);
  return { ok: true, alreadyMember: false, chatId: row.chat_id };
}

async function leaveCircle(userId, circleIdRaw) {
  const row = await getCircleRow(circleIdRaw);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const r = await q('DELETE FROM chat_members WHERE chat_id = ? AND user_id = ? RETURNING chat_id', [
    row.chat_id,
    userId,
  ]);
  if (r.rowCount > 0) {
    await syncCircleMemberCount(row.chat_id, row.id);
  }
  return { ok: true };
}

async function openOrCreateDm(userId, peerUserIdRaw) {
  const peer = String(peerUserIdRaw || '').trim();
  if (!peer || peer === userId) {
    const err = new Error('BAD_PEER');
    err.code = 'BAD_PEER';
    throw err;
  }
  const peerRow = await one('SELECT id, display_name, avatar_url, gender FROM users WHERE id = ?', [peer]);
  if (!peerRow) {
    const err = new Error('PEER_NOT_FOUND');
    err.code = 'PEER_NOT_FOUND';
    throw err;
  }
  const [a, b] = userId < peer ? [userId, peer] : [peer, userId];
  const existing = await one('SELECT chat_id FROM private_chats WHERE user1_id = ? AND user2_id = ?', [a, b]);
  const name =
    typeof peerRow.display_name === 'string' && peerRow.display_name.trim()
      ? peerRow.display_name.trim().slice(0, 64)
      : 'Circle user';
  if (existing) {
    return {
      chatId: existing.chat_id,
      peerUserId: peer,
      peerDisplayName: name,
        peerAvatarUrl: peerRow.avatar_url || null,
        peerGender: String(peerRow.gender || 'other').trim().toLowerCase(),
    };
  }
  const chatId = `dm-${crypto.randomUUID()}`;
  const t = Date.now();
  try {
    await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, 'Direct', t]);
    await q(
      'INSERT INTO private_chats (chat_id, user1_id, user2_id, created_at, updated_at) VALUES (?, ?, ?, ?, ?)',
      [chatId, a, b, t, t]
    );
  } catch (e) {
    if (e && e.code === '23505') {
      const again = await one('SELECT chat_id FROM private_chats WHERE user1_id = ? AND user2_id = ?', [a, b]);
      if (again) {
        await q('DELETE FROM chats WHERE id = ?', [chatId]).catch(() => {});
        return {
          chatId: again.chat_id,
          peerUserId: peer,
          peerDisplayName: name,
          peerAvatarUrl: peerRow.avatar_url || null,
          peerGender: String(peerRow.gender || 'other').trim().toLowerCase(),
        };
      }
    }
    await q('DELETE FROM chats WHERE id = ?', [chatId]).catch(() => {});
    throw e;
  }
  await messageService.addMember(chatId, a);
  await messageService.addMember(chatId, b);
  return {
    chatId,
    peerUserId: peer,
    peerDisplayName: name,
    peerAvatarUrl: peerRow.avatar_url || null,
    peerGender: String(peerRow.gender || 'other').trim().toLowerCase(),
  };
}

async function lookupUserByCircleId(circleIdRaw) {
  const raw = String(circleIdRaw || '').trim();
  if (!raw) return null;
  return one(
    `SELECT id, display_name, avatar_url, circle_id, gender
       FROM users
      WHERE circle_id IS NOT NULL AND UPPER(TRIM(circle_id)) = UPPER(?)`,
    [raw]
  );
}

async function listDiscoverableUsersForDm(currentUserId, { limit = 30, search = '' } = {}) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const needle = String(search || '').trim().toLowerCase();
  const rows = needle
    ? await many(
        `SELECT
            u.id,
            u.display_name,
            u.avatar_url,
            u.circle_id,
            u.gender
          FROM users u
          WHERE u.id <> ?
            AND u.circle_id IS NOT NULL
            AND COALESCE(u.profile_visibility, 'everyone') <> 'nobody'
            AND (
              COALESCE(u.profile_visibility, 'everyone') = 'everyone'
              OR (
                COALESCE(u.profile_visibility, 'everyone') = 'followers'
                AND EXISTS (
                  SELECT 1
                  FROM follows f
                  WHERE f.follower_user_id = ?
                    AND f.target_user_id = u.id
                )
              )
            )
            AND (
              LOWER(COALESCE(u.display_name, '')) LIKE ?
              OR LOWER(COALESCE(u.circle_id, '')) LIKE ?
            )
          ORDER BY LOWER(COALESCE(NULLIF(TRIM(u.display_name), ''), u.circle_id)) ASC
          LIMIT ?`,
        [currentUserId, currentUserId, `%${needle}%`, `%${needle}%`, lim]
      )
    : await many(
        `SELECT
            u.id,
            u.display_name,
            u.avatar_url,
            u.circle_id,
            u.gender
          FROM users u
          WHERE u.id <> ?
            AND u.circle_id IS NOT NULL
            AND COALESCE(u.profile_visibility, 'everyone') <> 'nobody'
            AND (
              COALESCE(u.profile_visibility, 'everyone') = 'everyone'
              OR (
                COALESCE(u.profile_visibility, 'everyone') = 'followers'
                AND EXISTS (
                  SELECT 1
                  FROM follows f
                  WHERE f.follower_user_id = ?
                    AND f.target_user_id = u.id
                )
              )
            )
          ORDER BY LOWER(COALESCE(NULLIF(TRIM(u.display_name), ''), u.circle_id)) ASC
          LIMIT ?`,
        [currentUserId, currentUserId, lim]
      );

  return rows.map((r) => ({
    peerUserId: String(r.id),
    displayName:
      typeof r.display_name === 'string' && r.display_name.trim()
        ? r.display_name.trim().slice(0, 64)
        : 'Circle user',
    circleId: String(r.circle_id || '').trim(),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    gender: String(r.gender || 'other').trim().toLowerCase(),
  }));
}

async function openPrivateChatByCircleId(currentUserId, circleIdRaw) {
  const peer = await lookupUserByCircleId(circleIdRaw);
  if (!peer) {
    const err = new Error('PEER_NOT_FOUND');
    err.code = 'PEER_NOT_FOUND';
    throw err;
  }
  const peerId = String(peer.id);
  if (peerId === currentUserId) {
    const err = new Error('BAD_PEER');
    err.code = 'BAD_PEER';
    throw err;
  }
  return openOrCreateDm(currentUserId, peerId);
}

async function listDmChats(userId, { limit = 30, search = '' } = {}) {
  const lim = Math.min(100, Math.max(1, Number(limit) || 30));
  const needle = String(search || '').trim().toLowerCase();
  const rows = await many(
    `SELECT
        d.chat_id,
        CASE WHEN d.user1_id = ? THEN d.user2_id ELSE d.user1_id END AS peer_user_id,
        COALESCE(NULLIF(TRIM(u.display_name), ''), 'Circle user') AS peer_display_name,
        u.avatar_url AS peer_avatar_url,
        u.gender AS peer_gender,
        COALESCE(MAX(m.created_at), d.created_at)::bigint AS last_activity_at,
        (
          SELECT COUNT(*)::bigint FROM messages mu
          WHERE mu.chat_id = d.chat_id
            AND mu.deleted_at IS NULL
            AND mu.sender_id <> ?
            AND mu.created_at > COALESCE(
              (SELECT COALESCE(NULLIF(cm.last_read_at, 0), cm.joined_at)
                 FROM chat_members cm
                WHERE cm.chat_id = d.chat_id AND cm.user_id = ?
                LIMIT 1),
              0
            )
        ) AS unread_count,
        COALESCE(
          (
            SELECT COALESCE(m2.text, '')
            FROM messages m2
            WHERE m2.chat_id = d.chat_id
              AND m2.deleted_at IS NULL
            ORDER BY m2.created_at DESC
            LIMIT 1
          ),
          ''
        ) AS last_message_text
      FROM private_chats d
      JOIN users u
        ON u.id = CASE WHEN d.user1_id = ? THEN d.user2_id ELSE d.user1_id END
      LEFT JOIN messages m
        ON m.chat_id = d.chat_id
       AND m.deleted_at IS NULL
      WHERE (d.user1_id = ? OR d.user2_id = ?)
      GROUP BY d.chat_id, d.created_at, peer_user_id, peer_display_name, peer_avatar_url, peer_gender
      ORDER BY COALESCE(MAX(m.created_at), d.created_at) DESC
      LIMIT ?`,
    [userId, userId, userId, userId, userId, userId, lim]
  );
  const filtered = needle
    ? rows.filter((r) => String(r.peer_display_name || '').toLowerCase().includes(needle))
    : rows;
  return filtered.map((r) => ({
    chatId: String(r.chat_id),
    peerUserId: String(r.peer_user_id),
    peerDisplayName: String(r.peer_display_name || 'Circle user'),
    peerAvatarUrl: r.peer_avatar_url ? String(r.peer_avatar_url) : null,
    peerGender: String(r.peer_gender || 'other').trim().toLowerCase(),
    lastActivityAt: Number(r.last_activity_at || 0),
    lastMessageText: String(r.last_message_text || ''),
    unreadCount: Number(r.unread_count || 0),
  }));
}

async function listLiveVoiceRooms(userId, { limit = 20, windowMs = 2 * 60 * 60 * 1000 } = {}) {
  const lim = Math.min(50, Math.max(1, Number(limit) || 20));
  const windowStart = Date.now() - Math.max(60_000, Number(windowMs) || 2 * 60 * 60 * 1000);
  const rows = await many(
    `SELECT
        c.id AS circle_id,
        c.slug,
        c.title,
        c.chat_id,
        c.member_count,
        COUNT(m.id)::bigint AS voice_message_count,
        COUNT(DISTINCT m.sender_id)::bigint AS active_speaker_count,
        MAX(m.created_at)::bigint AS last_voice_at,
        EXISTS (
          SELECT 1
          FROM chat_members cm
          WHERE cm.chat_id = c.chat_id
            AND cm.user_id = ?
        ) AS is_member
      FROM circles c
      JOIN messages m
        ON m.chat_id = c.chat_id
       AND m.type = 'voice'
       AND m.deleted_at IS NULL
       AND m.created_at >= ?
      GROUP BY c.id, c.slug, c.title, c.chat_id, c.member_count
      ORDER BY MAX(m.created_at) DESC
      LIMIT ?`,
    [userId, windowStart, lim]
  );
  return rows.map((r) => ({
    circleId: r.circle_id,
    slug: r.slug,
    title: r.title,
    chatId: r.chat_id,
    memberCount: Number(r.member_count || 0),
    voiceMessageCount: Number(r.voice_message_count || 0),
    activeSpeakerCount: Number(r.active_speaker_count || 0),
    lastVoiceAt: Number(r.last_voice_at || 0),
    isMember: Boolean(r.is_member),
  }));
}

async function listActiveVoiceRooms(userId, { limit = 20 } = {}) {
  const lim = Math.min(50, Math.max(1, Number(limit) || 20));
  const rows = await many(
    `SELECT
        vr.id AS room_id,
        vr.circle_id,
        c.slug,
        c.title AS circle_title,
        vr.title,
        vr.chat_id,
        vr.host_user_id,
        vr.started_at,
        COUNT(vrp.id)::bigint AS participant_count,
        EXISTS (
          SELECT 1 FROM voice_room_participants me
          WHERE me.room_id = vr.id
            AND me.user_id = ?
            AND me.left_at IS NULL
        ) AS joined_by_me
      FROM voice_rooms vr
      JOIN circles c ON c.id = vr.circle_id
      LEFT JOIN voice_room_participants vrp
        ON vrp.room_id = vr.id
       AND vrp.left_at IS NULL
      WHERE vr.ended_at IS NULL
      GROUP BY vr.id, vr.circle_id, c.slug, c.title, vr.title, vr.chat_id, vr.host_user_id, vr.started_at
      ORDER BY vr.started_at DESC
      LIMIT ?`,
    [userId, lim]
  );
  return rows.map((r) => ({
    roomId: r.room_id,
    circleId: r.circle_id,
    slug: r.slug,
    circleTitle: r.circle_title,
    title: r.title,
    chatId: r.chat_id,
    hostUserId: r.host_user_id,
    startedAt: Number(r.started_at || 0),
    participantCount: Number(r.participant_count || 0),
    joinedByMe: Boolean(r.joined_by_me),
  }));
}

async function startVoiceRoom(userId, circleIdRaw) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(userId, circle.chat_id))) {
    const err = new Error('NOT_MEMBER');
    err.code = 'NOT_MEMBER';
    throw err;
  }

  const existing = await one(
    `SELECT id, circle_id, chat_id, host_user_id, title, started_at
       FROM voice_rooms
      WHERE circle_id = ?
        AND ended_at IS NULL
      LIMIT 1`,
    [circle.id]
  );
  if (existing) {
    await joinVoiceRoom(userId, existing.id);
    return {
      roomId: existing.id,
      circleId: existing.circle_id,
      slug: circle.slug,
      circleTitle: circle.title,
      title: existing.title,
      chatId: existing.chat_id,
      hostUserId: existing.host_user_id,
      startedAt: Number(existing.started_at || 0),
      joinedByMe: true,
    };
  }

  const roomId = `vr-${crypto.randomUUID()}`;
  const participantId = `vrp-${crypto.randomUUID()}`;
  const now = Date.now();
  const title = `${circle.title} Voice Room`;
  await q(
    `INSERT INTO voice_rooms (id, circle_id, chat_id, host_user_id, title, started_at, ended_at)
     VALUES (?, ?, ?, ?, ?, ?, NULL)`,
    [roomId, circle.id, circle.chat_id, userId, title, now]
  );
  await q(
    `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
     VALUES (?, ?, ?, ?, NULL)`,
    [participantId, roomId, userId, now]
  );
  return {
    roomId,
    circleId: circle.id,
    slug: circle.slug,
    circleTitle: circle.title,
    title,
    chatId: circle.chat_id,
    hostUserId: userId,
    startedAt: now,
    joinedByMe: true,
  };
}

async function ensureAiCircleTestRoom(hostUserId) {
  const circle = await getCircleRow('ai');
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(hostUserId, circle.chat_id))) {
    await messageService.addMember(circle.chat_id, hostUserId);
    await syncCircleMemberCount(circle.chat_id, circle.id);
  }
  const existing = await one(
    `SELECT id, circle_id, chat_id, host_user_id, title, started_at
       FROM voice_rooms
      WHERE circle_id = ?
        AND title = 'AI Circle Test Room'
        AND ended_at IS NULL
      LIMIT 1`,
    [circle.id]
  );
  if (existing) {
    await joinVoiceRoom(hostUserId, existing.id);
    return {
      roomId: existing.id,
      circleId: existing.circle_id,
      slug: circle.slug,
      circleTitle: circle.title,
      title: existing.title,
      chatId: existing.chat_id,
      hostUserId: existing.host_user_id,
      startedAt: Number(existing.started_at || 0),
      joinedByMe: true,
    };
  }
  const roomId = `vr-${crypto.randomUUID()}`;
  const now = Date.now();
  await q(
    `INSERT INTO voice_rooms (id, circle_id, chat_id, host_user_id, title, started_at, ended_at)
     VALUES (?, ?, ?, ?, 'AI Circle Test Room', ?, NULL)`,
    [roomId, circle.id, circle.chat_id, hostUserId, now]
  );
  await q(
    `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
     VALUES (?, ?, ?, ?, NULL)`,
    [`vrp-${crypto.randomUUID()}`, roomId, hostUserId, now]
  );
  return {
    roomId,
    circleId: circle.id,
    slug: circle.slug,
    circleTitle: circle.title,
    title: 'AI Circle Test Room',
    chatId: circle.chat_id,
    hostUserId,
    startedAt: now,
    joinedByMe: true,
  };
}

async function joinVoiceRoom(userId, roomIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  if (!roomId) {
    const err = new Error('BAD_ROOM');
    err.code = 'BAD_ROOM';
    throw err;
  }
  const room = await one(
    `SELECT vr.id, vr.circle_id, vr.chat_id, c.slug
       FROM voice_rooms vr
       JOIN circles c ON c.id = vr.circle_id
      WHERE vr.id = ?
        AND vr.ended_at IS NULL
      LIMIT 1`,
    [roomId]
  );
  if (!room) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await messageService.isMember(userId, room.chat_id))) {
    const err = new Error('NOT_MEMBER');
    err.code = 'NOT_MEMBER';
    throw err;
  }
  const already = await one(
    `SELECT id
       FROM voice_room_participants
      WHERE room_id = ?
        AND user_id = ?
        AND left_at IS NULL
      LIMIT 1`,
    [roomId, userId]
  );
  if (!already) {
    await q(
      `INSERT INTO voice_room_participants (id, room_id, user_id, joined_at, left_at)
       VALUES (?, ?, ?, ?, NULL)`,
      [`vrp-${crypto.randomUUID()}`, roomId, userId, Date.now()]
    );
  }
  return { ok: true, roomId };
}

async function leaveVoiceRoom(userId, roomIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  if (!roomId) return { ok: true };
  await q(
    `UPDATE voice_room_participants
        SET left_at = ?
      WHERE room_id = ?
        AND user_id = ?
        AND left_at IS NULL`,
    [Date.now(), roomId, userId]
  );
  const activeCount = await one(
    `SELECT COUNT(*)::bigint AS c
       FROM voice_room_participants
      WHERE room_id = ?
        AND left_at IS NULL`,
    [roomId]
  );
  if (Number(activeCount?.c || 0) <= 0) {
    await q(
      `UPDATE voice_rooms
          SET ended_at = ?
        WHERE id = ?
          AND ended_at IS NULL`,
      [Date.now(), roomId]
    );
  }
  return { ok: true };
}

async function listVoiceRoomParticipants(roomIdRaw) {
  const roomId = String(roomIdRaw || '').trim();
  const room = await one(
    `SELECT id, title, circle_id, chat_id, host_user_id, started_at
       FROM voice_rooms
      WHERE id = ?
        AND ended_at IS NULL
      LIMIT 1`,
    [roomId]
  );
  if (!room) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const rows = await many(
    `SELECT p.user_id, p.joined_at, u.display_name, u.avatar_url
       FROM voice_room_participants p
       JOIN users u ON u.id = p.user_id
      WHERE p.room_id = ?
        AND p.left_at IS NULL
      ORDER BY p.joined_at ASC`,
    [roomId]
  );
  return {
    roomId: room.id,
    title: room.title,
    participants: rows.map((r) => ({
      userId: r.user_id,
      displayName: r.display_name || 'Circle user',
      avatarUrl: r.avatar_url || null,
      joinedAt: Number(r.joined_at || 0),
    })),
  };
}

module.exports = {
  seedCircles,
  listDiscoverCircles,
  listLiveVoiceRooms,
  listActiveVoiceRooms,
  startVoiceRoom,
  ensureAiCircleTestRoom,
  joinVoiceRoom,
  leaveVoiceRoom,
  listVoiceRoomParticipants,
  getCircleContext,
  joinCircle,
  leaveCircle,
  openOrCreateDm,
  listDmChats,
  listDiscoverableUsersForDm,
  lookupUserByCircleId,
  openPrivateChatByCircleId,
};
