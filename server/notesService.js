const crypto = require('crypto');
const { many, one, q } = require('./db');

const NOTE_TYPES = new Set(['text', 'photo', 'video', 'voice', 'mood', 'music', 'location', 'moment']);
const PRIVACY_LEVELS = new Set(['public', 'friends', 'circle_members', 'private', 'custom']);
const REACTION_EMOJI = new Set(['❤️', '👍', '😊', '😂', '😮', '🙏', '✨', '🔥']);

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function safeJsonParse(raw, fallback) {
  if (raw == null) return fallback;
  if (typeof raw === 'object') return raw;
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw);
  } catch {
    return fallback;
  }
}

function normalizeNoteType(t) {
  const v = String(t || 'text').toLowerCase();
  return NOTE_TYPES.has(v) ? v : 'text';
}

function normalizePrivacy(p) {
  const v = String(p || 'public').toLowerCase();
  return PRIVACY_LEVELS.has(v) ? v : 'public';
}

function normalizeMedia(raw, legacyImageUrls) {
  if (Array.isArray(raw) && raw.length) {
    return raw
      .filter((m) => m && typeof m === 'object' && typeof m.url === 'string' && m.url.startsWith('http'))
      .slice(0, 8)
      .map((m) => ({
        type: ['image', 'video', 'voice'].includes(String(m.type)) ? String(m.type) : 'image',
        url: String(m.url),
        thumbUrl: m.thumbUrl && String(m.thumbUrl).startsWith('http') ? String(m.thumbUrl) : null,
        durationMs: m.durationMs != null ? Number(m.durationMs) : null,
      }));
  }
  const imgs = Array.isArray(legacyImageUrls) ? legacyImageUrls : [];
  return imgs
    .filter((u) => typeof u === 'string' && u.startsWith('http'))
    .slice(0, 8)
    .map((url) => ({ type: 'image', url, thumbUrl: null, durationMs: null }));
}

function mapNoteRow(r, viewerId, extras = {}) {
  const media = normalizeMedia(safeJsonParse(r.media_json, []), safeJsonParse(r.image_urls, []));
  const mood = safeJsonParse(r.mood_json, {});
  const location = safeJsonParse(r.location_json, {});
  const imageUrls = media.filter((m) => m.type === 'image').map((m) => m.url);
  return {
    id: String(r.id),
    targetUserId: String(r.target_user_id),
    authorUserId: String(r.author_user_id),
    authorName: String(r.author_name || 'Circle user'),
    authorAvatarUrl: r.author_avatar_url || null,
    body: String(r.body || ''),
    noteType: normalizeNoteType(r.note_type),
    privacy: normalizePrivacy(r.privacy),
    mood,
    location,
    media,
    imageUrls,
    isPinned: Boolean(r.is_pinned),
    isArchived: Boolean(r.is_archived),
    commentsEnabled: r.comments_enabled == null ? true : Boolean(r.comments_enabled),
    scheduledAt: r.scheduled_at != null ? Number(r.scheduled_at) : null,
    createdAt: Number(r.created_at),
    updatedAt: Number(r.updated_at),
    commentCount: Number(r.comment_count || 0),
    reactionCount: Number(r.reaction_count || 0),
    saveCount: Number(r.save_count || 0),
    viewerReacted: Boolean(r.viewer_reacted),
    viewerSaved: Boolean(r.viewer_saved),
    reactionSummary: extras.reactionSummary || [],
  };
}

async function isFollowing(viewerId, targetUserId) {
  if (!viewerId || !targetUserId || viewerId === targetUserId) return true;
  const row = await one(
    `SELECT 1 AS ok FROM follows
     WHERE (follower_user_id = ? AND target_user_id = ?)
        OR (follower_user_id = ? AND target_user_id = ?)
     LIMIT 1`,
    [viewerId, targetUserId, targetUserId, viewerId]
  );
  return Boolean(row);
}

async function sharesCircle(viewerId, targetUserId) {
  if (!viewerId || !targetUserId || viewerId === targetUserId) return true;
  const row = await one(
    `SELECT 1 AS ok FROM circle_members a
     INNER JOIN circle_members b ON b.circle_id = a.circle_id
     WHERE a.user_id = ? AND b.user_id = ?
     LIMIT 1`,
    [viewerId, targetUserId]
  );
  return Boolean(row);
}

async function canViewNote(viewerId, noteRow) {
  const ownerId = String(noteRow.target_user_id);
  const authorId = String(noteRow.author_user_id);
  if (authorId !== ownerId) return false;
  if (viewerId === ownerId) return true;
  if (String(noteRow.moderation_state) !== 'visible') return false;
  if (Boolean(noteRow.is_archived) && viewerId !== ownerId) return false;
  const sched = noteRow.scheduled_at != null ? Number(noteRow.scheduled_at) : null;
  if (sched && sched > now() && viewerId !== ownerId) return false;

  const privacy = normalizePrivacy(noteRow.privacy);
  if (privacy === 'private') return false;
  if (privacy === 'public') return true;
  if (privacy === 'friends') return isFollowing(viewerId, ownerId);
  if (privacy === 'circle_members') return sharesCircle(viewerId, ownerId);
  if (privacy === 'custom') return isFollowing(viewerId, ownerId);
  return false;
}

function noteSelectExtras(viewerId) {
  return `
    u.display_name AS author_name,
    u.avatar_url AS author_avatar_url,
    (SELECT COUNT(*) FROM user_note_comments c WHERE c.note_id = n.id AND c.moderation_state = 'visible') AS comment_count,
    (SELECT COUNT(*) FROM user_note_reactions r WHERE r.note_id = n.id) AS reaction_count,
    (SELECT COUNT(*) FROM user_note_saves s WHERE s.note_id = n.id) AS save_count,
    EXISTS(SELECT 1 FROM user_note_reactions vr WHERE vr.note_id = n.id AND vr.user_id = ?) AS viewer_reacted,
    EXISTS(SELECT 1 FROM user_note_saves vs WHERE vs.note_id = n.id AND vs.user_id = ?) AS viewer_saved
  `;
}

async function reactionSummaryForNotes(noteIds) {
  if (!noteIds.length) return {};
  const placeholders = noteIds.map(() => '?').join(',');
  const rows = await many(
    `SELECT note_id, emoji, COUNT(*) AS cnt
     FROM user_note_reactions
     WHERE note_id IN (${placeholders})
     GROUP BY note_id, emoji
     ORDER BY cnt DESC`,
    noteIds
  );
  const map = {};
  for (const r of rows) {
    const id = String(r.note_id);
    if (!map[id]) map[id] = [];
    map[id].push({ emoji: String(r.emoji), count: Number(r.cnt) });
  }
  return map;
}

async function listProfileNotes(viewerId, targetUserId, opts = {}) {
  const limit = Math.min(50, Math.max(1, Number(opts.limit) || 20));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const includeArchived = Boolean(opts.includeArchived) && viewerId === targetUserId;
  const privacyFilter = String(opts.privacy || 'all');

  const rows = await many(
    `SELECT
       n.id, n.target_user_id, n.author_user_id, n.body, n.image_urls, n.media_json,
       n.note_type, n.privacy, n.mood_json, n.location_json, n.is_pinned, n.is_archived,
       n.comments_enabled, n.scheduled_at, n.moderation_state, n.created_at, n.updated_at,
       ${noteSelectExtras(viewerId)}
     FROM user_notes n
     JOIN users u ON u.id = n.author_user_id
     WHERE n.target_user_id = ?
       AND n.author_user_id = n.target_user_id
       AND n.moderation_state = 'visible'
       ${includeArchived ? '' : 'AND n.is_archived = 0'}
     ORDER BY n.is_pinned DESC, n.created_at DESC
     LIMIT ? OFFSET ?`,
    [viewerId, viewerId, targetUserId, limit + 30, offset]
  );

  const visible = [];
  for (const r of rows) {
    if (!(await canViewNote(viewerId, r))) continue;
    if (privacyFilter !== 'all' && normalizePrivacy(r.privacy) !== privacyFilter) continue;
    visible.push(r);
    if (visible.length >= limit) break;
  }

  const ids = visible.map((r) => String(r.id));
  const summaries = await reactionSummaryForNotes(ids);
  return {
    notes: visible.map((r) => mapNoteRow(r, viewerId, { reactionSummary: summaries[String(r.id)] || [] })),
    limit,
    offset,
  };
}

async function listFriendsNotesFeed(viewerId, opts = {}) {
  const limit = Math.min(40, Math.max(1, Number(opts.limit) || 15));
  const offset = Math.max(0, Number(opts.offset) || 0);

  const rows = await many(
    `SELECT
       n.id, n.target_user_id, n.author_user_id, n.body, n.image_urls, n.media_json,
       n.note_type, n.privacy, n.mood_json, n.location_json, n.is_pinned, n.is_archived,
       n.comments_enabled, n.scheduled_at, n.moderation_state, n.created_at, n.updated_at,
       ${noteSelectExtras(viewerId)}
     FROM user_notes n
     JOIN users u ON u.id = n.author_user_id
     INNER JOIN follows f ON f.target_user_id = n.target_user_id AND f.follower_user_id = ?
     WHERE n.author_user_id = n.target_user_id
       AND n.moderation_state = 'visible'
       AND n.is_archived = 0
       AND n.privacy IN ('public', 'friends', 'circle_members', 'custom')
     ORDER BY n.created_at DESC
     LIMIT ? OFFSET ?`,
    [viewerId, viewerId, viewerId, limit + 40, offset]
  );

  const visible = [];
  for (const r of rows) {
    if (!(await canViewNote(viewerId, r))) continue;
    visible.push(r);
    if (visible.length >= limit) break;
  }

  const ids = visible.map((r) => String(r.id));
  const summaries = await reactionSummaryForNotes(ids);
  return {
    notes: visible.map((r) => mapNoteRow(r, viewerId, { reactionSummary: summaries[String(r.id)] || [] })),
    limit,
    offset,
  };
}

async function getNoteById(viewerId, noteId) {
  const r = await one(
    `SELECT
       n.id, n.target_user_id, n.author_user_id, n.body, n.image_urls, n.media_json,
       n.note_type, n.privacy, n.mood_json, n.location_json, n.is_pinned, n.is_archived,
       n.comments_enabled, n.scheduled_at, n.moderation_state, n.created_at, n.updated_at,
       ${noteSelectExtras(viewerId)}
     FROM user_notes n
     JOIN users u ON u.id = n.author_user_id
     WHERE n.id = ?
     LIMIT 1`,
    [viewerId, viewerId, noteId]
  );
  if (!r) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await canViewNote(viewerId, r))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const summaries = await reactionSummaryForNotes([noteId]);
  return mapNoteRow(r, viewerId, { reactionSummary: summaries[noteId] || [] });
}

async function createNote(ownerUserId, payload) {
  const body = String(payload.body || '').trim();
  const media = normalizeMedia(payload.media, payload.imageUrls);
  const noteType = normalizeNoteType(payload.noteType || (media[0]?.type === 'video' ? 'video' : media.length ? 'photo' : 'text'));
  if (!body && media.length === 0) {
    const err = new Error('BODY_REQUIRED');
    err.code = 'BODY_REQUIRED';
    throw err;
  }
  if (body.length > 4000) {
    const err = new Error('BODY_TOO_LONG');
    err.code = 'BODY_TOO_LONG';
    throw err;
  }

  const privacy = normalizePrivacy(payload.privacy);
  const mood = payload.mood && typeof payload.mood === 'object' ? payload.mood : {};
  const location = payload.location && typeof payload.location === 'object' ? payload.location : {};
  const scheduledAt = payload.scheduledAt != null ? Number(payload.scheduledAt) : null;
  const commentsEnabled = payload.commentsEnabled !== false ? 1 : 0;
  const imageUrls = media.filter((m) => m.type === 'image').map((m) => m.url);

  const noteId = newId();
  const ts = now();
  await q(
    `INSERT INTO user_notes (
       id, target_user_id, author_user_id, body, image_urls, media_json,
       note_type, privacy, mood_json, location_json, is_pinned, is_archived,
       comments_enabled, scheduled_at, moderation_state, created_at, updated_at
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      noteId,
      ownerUserId,
      ownerUserId,
      body || (media.length ? ' ' : ''),
      JSON.stringify(imageUrls),
      JSON.stringify(media),
      noteType,
      privacy,
      JSON.stringify(mood),
      JSON.stringify(location),
      0,
      0,
      commentsEnabled,
      scheduledAt,
      'visible',
      ts,
      ts,
    ]
  );
  return { noteId };
}

async function updateNote(ownerUserId, noteId, patch) {
  const row = await one(
    `SELECT target_user_id, author_user_id FROM user_notes WHERE id = ? LIMIT 1`,
    [noteId]
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.target_user_id) !== ownerUserId || String(row.author_user_id) !== ownerUserId) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }

  const sets = [];
  const vals = [];
  if (patch.isPinned != null) {
    sets.push('is_pinned = ?');
    vals.push(patch.isPinned ? 1 : 0);
  }
  if (patch.isArchived != null) {
    sets.push('is_archived = ?');
    vals.push(patch.isArchived ? 1 : 0);
  }
  if (patch.privacy != null) {
    sets.push('privacy = ?');
    vals.push(normalizePrivacy(patch.privacy));
  }
  if (patch.commentsEnabled != null) {
    sets.push('comments_enabled = ?');
    vals.push(patch.commentsEnabled ? 1 : 0);
  }
  if (!sets.length) return { ok: true };
  sets.push('updated_at = ?');
  vals.push(now(), noteId);
  await q(`UPDATE user_notes SET ${sets.join(', ')} WHERE id = ?`, vals);
  return { ok: true };
}

async function deleteNote(requesterId, noteId) {
  const row = await one(
    `SELECT author_user_id, target_user_id FROM user_notes WHERE id = ? LIMIT 1`,
    [noteId]
  );
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const isOwner = String(row.target_user_id) === requesterId;
  if (!isOwner) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  await q(`DELETE FROM user_notes WHERE id = ?`, [noteId]);
  return { ok: true };
}

async function toggleReaction(userId, noteId, emoji = '❤️') {
  const note = await one(`SELECT target_user_id, author_user_id, moderation_state FROM user_notes WHERE id = ?`, [noteId]);
  if (!note) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await canViewNote(userId, note))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const e = REACTION_EMOJI.has(emoji) ? emoji : '❤️';
  const existing = await one(
    `SELECT id FROM user_note_reactions WHERE note_id = ? AND user_id = ? AND emoji = ? LIMIT 1`,
    [noteId, userId, e]
  );
  if (existing) {
    await q(`DELETE FROM user_note_reactions WHERE id = ?`, [existing.id]);
    return { reacted: false, emoji: e };
  }
  await q(
    `INSERT INTO user_note_reactions (id, note_id, user_id, emoji, created_at) VALUES (?, ?, ?, ?, ?)`,
    [newId(), noteId, userId, e, now()]
  );
  return { reacted: true, emoji: e };
}

async function toggleSave(userId, noteId) {
  const note = await one(`SELECT target_user_id, author_user_id, moderation_state, privacy, is_archived, scheduled_at FROM user_notes WHERE id = ?`, [noteId]);
  if (!note) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await canViewNote(userId, note))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const existing = await one(`SELECT 1 AS ok FROM user_note_saves WHERE note_id = ? AND user_id = ?`, [noteId, userId]);
  if (existing) {
    await q(`DELETE FROM user_note_saves WHERE note_id = ? AND user_id = ?`, [noteId, userId]);
    return { saved: false };
  }
  await q(`INSERT INTO user_note_saves (note_id, user_id, created_at) VALUES (?, ?, ?)`, [noteId, userId, now()]);
  return { saved: true };
}

async function listSavedNotes(userId, opts = {}) {
  const limit = Math.min(50, Math.max(1, Number(opts.limit) || 20));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const rows = await many(
    `SELECT
       n.id, n.target_user_id, n.author_user_id, n.body, n.image_urls, n.media_json,
       n.note_type, n.privacy, n.mood_json, n.location_json, n.is_pinned, n.is_archived,
       n.comments_enabled, n.scheduled_at, n.moderation_state, n.created_at, n.updated_at,
       ${noteSelectExtras(userId)}
     FROM user_note_saves s
     JOIN user_notes n ON n.id = s.note_id
     JOIN users u ON u.id = n.author_user_id
     WHERE s.user_id = ?
     ORDER BY s.created_at DESC
     LIMIT ? OFFSET ?`,
    [userId, userId, userId, limit, offset]
  );
  const visible = [];
  for (const r of rows) {
    if (await canViewNote(userId, r)) visible.push(r);
  }
  const ids = visible.map((r) => String(r.id));
  const summaries = await reactionSummaryForNotes(ids);
  return {
    notes: visible.map((r) => mapNoteRow(r, userId, { reactionSummary: summaries[String(r.id)] || [] })),
    limit,
    offset,
  };
}

async function listComments(viewerId, noteId, opts = {}) {
  const note = await one(`SELECT * FROM user_notes WHERE id = ? LIMIT 1`, [noteId]);
  if (!note) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await canViewNote(viewerId, note))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const limit = Math.min(100, Math.max(1, Number(opts.limit) || 40));
  const offset = Math.max(0, Number(opts.offset) || 0);
  const rows = await many(
    `SELECT
       c.id, c.note_id, c.author_user_id, c.body, c.parent_id, c.is_pinned,
       c.created_at, c.updated_at,
       u.display_name AS author_name, u.avatar_url AS author_avatar_url
     FROM user_note_comments c
     JOIN users u ON u.id = c.author_user_id
     WHERE c.note_id = ? AND c.moderation_state = 'visible'
     ORDER BY c.is_pinned DESC, c.created_at ASC
     LIMIT ? OFFSET ?`,
    [noteId, limit, offset]
  );
  return {
    comments: rows.map((r) => ({
      id: String(r.id),
      noteId: String(r.note_id),
      authorUserId: String(r.author_user_id),
      authorName: String(r.author_name || 'Circle user'),
      authorAvatarUrl: r.author_avatar_url || null,
      body: String(r.body),
      parentId: r.parent_id ? String(r.parent_id) : null,
      isPinned: Boolean(r.is_pinned),
      createdAt: Number(r.created_at),
      updatedAt: Number(r.updated_at),
    })),
    limit,
    offset,
  };
}

async function createComment(userId, noteId, payload) {
  const note = await one(
    `SELECT target_user_id, comments_enabled, moderation_state, privacy, is_archived, scheduled_at, author_user_id
     FROM user_notes WHERE id = ? LIMIT 1`,
    [noteId]
  );
  if (!note) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (!(await canViewNote(userId, note))) {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  if (!Boolean(note.comments_enabled)) {
    const err = new Error('COMMENTS_DISABLED');
    err.code = 'COMMENTS_DISABLED';
    throw err;
  }
  const text = String(payload.body || '').trim();
  if (!text) {
    const err = new Error('BODY_REQUIRED');
    err.code = 'BODY_REQUIRED';
    throw err;
  }
  if (text.length > 1500) {
    const err = new Error('BODY_TOO_LONG');
    err.code = 'BODY_TOO_LONG';
    throw err;
  }
  const parentId = payload.parentId ? String(payload.parentId).trim() : null;
  if (parentId) {
    const parent = await one(`SELECT note_id FROM user_note_comments WHERE id = ? LIMIT 1`, [parentId]);
    if (!parent || String(parent.note_id) !== noteId) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  }
  const commentId = newId();
  const ts = now();
  await q(
    `INSERT INTO user_note_comments (id, note_id, author_user_id, body, parent_id, moderation_state, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [commentId, noteId, userId, text, parentId, 'visible', ts, ts]
  );
  return { commentId, targetUserId: String(note.target_user_id) };
}

async function profileNotesStats(targetUserId, viewerId) {
  const { notes } = await listProfileNotes(viewerId, targetUserId, { limit: 1, offset: 0 });
  const totalRow = await one(
    `SELECT COUNT(*) AS cnt FROM user_notes
     WHERE target_user_id = ? AND author_user_id = target_user_id AND moderation_state = 'visible' AND is_archived = 0`,
    [targetUserId]
  );
  const pinnedRow = await one(
    `SELECT COUNT(*) AS cnt FROM user_notes
     WHERE target_user_id = ? AND author_user_id = target_user_id AND is_pinned = 1 AND moderation_state = 'visible'`,
    [targetUserId]
  );
  return {
    total: Number(totalRow?.cnt || 0),
    pinned: Number(pinnedRow?.cnt || 0),
    latestPreview: notes[0] || null,
  };
}

module.exports = {
  NOTE_TYPES,
  PRIVACY_LEVELS,
  REACTION_EMOJI,
  listProfileNotes,
  listFriendsNotesFeed,
  listSavedNotes,
  getNoteById,
  createNote,
  updateNote,
  deleteNote,
  toggleReaction,
  toggleSave,
  listComments,
  createComment,
  profileNotesStats,
};
