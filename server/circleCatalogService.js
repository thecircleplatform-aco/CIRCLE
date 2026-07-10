const crypto = require('crypto');
const { one, many, q } = require('./db');
const privateCircleService = require('./privateCircleService');
const {
  ensureOfficialPublisherAccount,
  officialPublisherMeta,
  CIRCLE_OFFICIAL_AVATAR_KEY,
} = require('./officialPublisherService');

const CIRCLE_KINDS = new Set([
  'save_messages',
  'pinned_messages',
  'rivenn_ai',
  'ghost_security',
  'ai_support',
  'translator',
  'web_console',
  'family',
  'class_study',
  'circle_notes',
  'smart_reminders',
  'circle_studio',
  'video_rooms',
  'creator_store',
]);

const CATALOG_STATUSES = new Set(['draft', 'published', 'archived']);

const SAVE_MESSAGES_BANNER_KEY = 'mart:save-messages-cover';

const MART_COVER_BY_KIND = {
  save_messages: 'mart:save-messages-cover',
  pinned_messages: 'mart:pinned-messages-cover',
  rivenn_ai: 'mart:rivenn-ai-cover',
  ghost_security: 'mart:ghost-security-cover',
  ai_support: 'mart:ai-support-cover',
  translator: 'mart:translator-cover',
  web_console: 'mart:web-console-cover',
  family: 'mart:family-cover',
  class_study: 'mart:class-study-cover',
  circle_notes: 'mart:circle-notes-cover',
  smart_reminders: 'mart:smart-reminders-cover',
  circle_studio: 'mart:class-study-cover',
  circle_manager: 'mart:class-study-cover',
};

function martCoverKey(kind) {
  return MART_COVER_BY_KIND[kind] || SAVE_MESSAGES_BANNER_KEY;
}

/** Mini-circles shown in Mart — all published to clients. */
const MART_PUBLISHED_KINDS = [
  'circle_studio',
  'circle_manager',
  'save_messages',
  'pinned_messages',
  'rivenn_ai',
  'ghost_security',
  'ai_support',
  'translator',
  'web_console',
  'family',
  'class_study',
  'circle_notes',
  'smart_reminders',
  'circle_manager',
];

const DEFAULT_CATALOG = [
  {
    slug: 'circle-studio',
    kind: 'circle_studio',
    title: 'Circle Studio',
    description:
      'Create and manage Explore Circles and programmable Mini Circles from one workspace.',
    sortOrder: 5,
    bannerUrl: martCoverKey('circle_studio'),
    iconUrl: martCoverKey('circle_studio'),
  },
  {
    slug: 'circle-manager',
    kind: 'circle_manager',
    title: 'Circle Drops',
    description:
      'Admin Drops hubs for your public Circles — share announcements and media; members chat in the Circle.',
    sortOrder: 6,
    bannerUrl: martCoverKey('circle_manager'),
    iconUrl: martCoverKey('circle_manager'),
  },
  {
    slug: 'save-messages',
    kind: 'save_messages',
    title: 'Saved Messages',
    description:
      'Save messages from any chat into one personal feed. Tap a saved item to jump back to the original message.',
    sortOrder: 10,
    bannerUrl: SAVE_MESSAGES_BANNER_KEY,
    iconUrl: SAVE_MESSAGES_BANNER_KEY,
  },
  {
    slug: 'pinned-messages',
    kind: 'pinned_messages',
    title: 'Pinned Messages',
    description:
      'Every message you pinned across chats — one feed with quick links back to the source.',
    sortOrder: 20,
    bannerUrl: martCoverKey('pinned_messages'),
    iconUrl: martCoverKey('pinned_messages'),
  },
  {
    slug: 'rivenn-ai',
    kind: 'rivenn_ai',
    title: 'Rivenn AI Chat',
    description:
      'Your in-circle AI coach — ask Rivenn for help, drafts, and ideas without leaving chat.',
    sortOrder: 30,
    bannerUrl: martCoverKey('rivenn_ai'),
    iconUrl: martCoverKey('rivenn_ai'),
  },
  {
    slug: 'ghost-security',
    kind: 'ghost_security',
    title: 'Ghost Security Chat',
    description:
      'Protected chats with Ghost mode — blur previews, lock threads, and security tooling.',
    sortOrder: 40,
    bannerUrl: martCoverKey('ghost_security'),
    iconUrl: martCoverKey('ghost_security'),
  },
  {
    slug: 'ai-support-247',
    kind: 'ai_support',
    title: 'AI Support 24/7',
    description:
      'Circle AI Support any time — troubleshooting, summaries, and guided help day or night.',
    sortOrder: 50,
    bannerUrl: martCoverKey('ai_support'),
    iconUrl: martCoverKey('ai_support'),
  },
  {
    slug: 'translator',
    kind: 'translator',
    title: 'Translator',
    description: 'Translate messages and compose in any language — built into your chats.',
    sortOrder: 60,
    bannerUrl: martCoverKey('translator'),
    iconUrl: martCoverKey('translator'),
  },
  {
    slug: 'web-console',
    kind: 'web_console',
    title: 'Web Console',
    description:
      'Secure in-app browser. Links from chats ask: open in Web Console (scanned, safer) or your device browser.',
    sortOrder: 70,
    bannerUrl: martCoverKey('web_console'),
    iconUrl: martCoverKey('web_console'),
  },
  {
    slug: 'family',
    kind: 'family',
    title: 'Family Circle',
    description: 'A private circle for your family — chat, add members, and plan together.',
    sortOrder: 80,
    bannerUrl: martCoverKey('family'),
    iconUrl: martCoverKey('family'),
  },
  {
    slug: 'class-study',
    kind: 'class_study',
    title: 'Class / Study Circle',
    description: 'Run a class or study group with channels, members, and shared study space.',
    sortOrder: 90,
    bannerUrl: martCoverKey('class_study'),
    iconUrl: martCoverKey('class_study'),
  },
  {
    slug: 'circle-notes',
    kind: 'circle_notes',
    title: 'Circle Notes',
    description: 'Quick personal notes circle — jot ideas and to-dos in one place.',
    sortOrder: 100,
    bannerUrl: martCoverKey('circle_notes'),
    iconUrl: martCoverKey('circle_notes'),
  },
  {
    slug: 'smart-reminders',
    kind: 'smart_reminders',
    title: 'Smart Reminders',
    description: 'Reminders tied to your chats and circles — never miss a follow-up.',
    sortOrder: 110,
    bannerUrl: martCoverKey('smart_reminders'),
    iconUrl: martCoverKey('smart_reminders'),
  },
];

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function normalizeKind(raw) {
  const k = typeof raw === 'string' ? raw.trim().toLowerCase() : '';
  return CIRCLE_KINDS.has(k) ? k : null;
}

function normalizeStatus(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : 'draft';
  return CATALOG_STATUSES.has(s) ? s : 'draft';
}

function parseJson(raw, fallback) {
  try {
    const v = JSON.parse(raw || '');
    return v ?? fallback;
  } catch {
    return fallback;
  }
}

function catalogDisplayTitle(r) {
  const kind = String(r?.kind || '');
  const raw = String(r?.title || '').trim();
  if (kind === 'save_messages') {
    if (!raw || /^saved messages(\s+circle)?$/i.test(raw)) return 'Saved Messages';
    return raw.replace(/\s+Circle$/i, '').trim() || 'Saved Messages';
  }
  return raw;
}

function rowToCatalogItem(r) {
  if (!r) return null;
  const reviewCount = Number(r.review_count ?? r.reviewCount ?? 0);
  const installCount = Number(r.install_count ?? r.installCount ?? 0);
  const avgRatingRaw = Number(r.avg_rating ?? r.avgRating ?? 0);
  const avgRating = reviewCount > 0 ? Number(avgRatingRaw.toFixed(1)) : null;
  const commentCount = Number(r.comment_count ?? r.commentCount ?? 0);
  return {
    id: String(r.id),
    slug: String(r.slug || ''),
    title: catalogDisplayTitle(r),
    description: String(r.description || ''),
    iconUrl: r.icon_url ? String(r.icon_url) : null,
    bannerUrl: r.banner_url ? String(r.banner_url) : null,
    kind: String(r.kind || ''),
    status: String(r.status || 'draft'),
    configSchema: parseJson(r.config_schema_json, {}),
    sortOrder: Number(r.sort_order || 0),
    publisherUserId: r.publisher_user_id ? String(r.publisher_user_id) : null,
    publisherDisplayName: r.publisher_display_name
      ? String(r.publisher_display_name)
      : 'Circle Official',
    publisherAvatarUrl: r.publisher_avatar_url ? String(r.publisher_avatar_url) : null,
    verificationVariant: r.verification_variant ? String(r.verification_variant) : 'company',
    createdByAdminId: r.created_by_admin_id ? String(r.created_by_admin_id) : null,
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || 0),
    installCount,
    reviewCount,
    avgRating,
    commentCount,
  };
}

function rowToCatalogReview(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    catalogItemId: String(r.catalog_item_id),
    userId: String(r.user_id),
    author: String(r.display_name || 'Member'),
    rating: Number(r.rating || 0),
    body: String(r.body || ''),
    createdAt: Number(r.created_at || 0),
    updatedAt: Number(r.updated_at || 0),
  };
}

function rowToCatalogComment(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    catalogItemId: String(r.catalog_item_id),
    userId: String(r.user_id),
    author: String(r.display_name || 'Member'),
    body: String(r.body || ''),
    createdAt: Number(r.created_at || 0),
  };
}

const CATALOG_STATS_SQL = `
  COALESCE(inst.c, 0)::bigint AS install_count,
  COALESCE(rev.review_count, 0)::bigint AS review_count,
  COALESCE(rev.avg_rating, 0) AS avg_rating,
  COALESCE(com.comment_count, 0)::bigint AS comment_count
`;

const CATALOG_STATS_JOINS = `
  LEFT JOIN (
    SELECT catalog_item_id, COUNT(*)::bigint AS c
      FROM user_circle_installs
     GROUP BY catalog_item_id
  ) inst ON inst.catalog_item_id = c.id
  LEFT JOIN (
    SELECT catalog_item_id,
           COUNT(*)::bigint AS review_count,
           AVG(rating) AS avg_rating
      FROM catalog_item_reviews
     GROUP BY catalog_item_id
  ) rev ON rev.catalog_item_id = c.id
  LEFT JOIN (
    SELECT catalog_item_id, COUNT(*)::bigint AS comment_count
      FROM catalog_item_comments
     GROUP BY catalog_item_id
  ) com ON com.catalog_item_id = c.id
`;

function rowToInstall(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    catalogItemId: String(r.catalog_item_id),
    kind: String(r.kind || ''),
    privateCircleId: r.private_circle_id ? String(r.private_circle_id) : null,
    title: String(r.title || ''),
    config: parseJson(r.config_json, {}),
    installedAt: Number(r.installed_at || 0),
    catalogTitle: r.catalog_title ? String(r.catalog_title) : undefined,
    catalogSlug: r.catalog_slug ? String(r.catalog_slug) : undefined,
  };
}

function rowToSavedRef(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    installId: String(r.install_id),
    userId: String(r.user_id),
    sourceChatId: String(r.source_chat_id),
    sourceMessageId: String(r.source_message_id),
    sourceMode: String(r.source_mode || 'circle'),
    sourceTargetId: String(r.source_target_id || ''),
    sourceChatTitle: String(r.source_chat_title || ''),
    snippet: String(r.snippet || ''),
    senderLabel: String(r.sender_label || ''),
    savedAt: Number(r.saved_at || 0),
  };
}

function rowToPinnedRef(r) {
  if (!r) return null;
  return {
    id: String(r.id),
    userId: String(r.user_id),
    chatId: String(r.chat_id),
    messageId: String(r.message_id),
    sourceMode: String(r.source_mode || 'circle'),
    sourceTargetId: String(r.source_target_id || ''),
    sourceChatTitle: String(r.source_chat_title || ''),
    snippet: String(r.snippet || ''),
    senderLabel: String(r.sender_label || ''),
    pinnedAt: Number(r.pinned_at || 0),
  };
}

async function ensureCircleCatalogSchema() {
  await q(`
    CREATE TABLE IF NOT EXISTS circle_catalog_items (
      id TEXT PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      icon_url TEXT,
      banner_url TEXT,
      kind TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'draft',
      config_schema_json TEXT NOT NULL DEFAULT '{}',
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_by_admin_id TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_circle_catalog_status_sort ON circle_catalog_items (status, sort_order ASC, created_at DESC)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_circle_catalog_kind ON circle_catalog_items (kind, status)`
  );

  for (const [col, def] of [
    ['publisher_user_id', 'TEXT'],
    ['publisher_display_name', "TEXT NOT NULL DEFAULT 'Circle Official'"],
    ['publisher_avatar_url', 'TEXT'],
    ['verification_variant', "TEXT NOT NULL DEFAULT 'company'"],
  ]) {
    try {
      await q(`ALTER TABLE circle_catalog_items ADD COLUMN ${col} ${def}`);
    } catch {
      // column already exists
    }
  }

  await q(`
    CREATE TABLE IF NOT EXISTS user_circle_installs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      catalog_item_id TEXT NOT NULL REFERENCES circle_catalog_items(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      private_circle_id TEXT,
      title TEXT NOT NULL DEFAULT '',
      config_json TEXT NOT NULL DEFAULT '{}',
      installed_at BIGINT NOT NULL,
      UNIQUE(user_id, kind)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_user_circle_installs_user ON user_circle_installs (user_id, installed_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS saved_message_refs (
      id TEXT PRIMARY KEY,
      install_id TEXT NOT NULL REFERENCES user_circle_installs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      source_chat_id TEXT NOT NULL,
      source_message_id TEXT NOT NULL,
      source_mode TEXT NOT NULL DEFAULT 'circle',
      source_target_id TEXT NOT NULL DEFAULT '',
      source_chat_title TEXT NOT NULL DEFAULT '',
      snippet TEXT NOT NULL DEFAULT '',
      sender_label TEXT NOT NULL DEFAULT '',
      saved_at BIGINT NOT NULL,
      UNIQUE(user_id, source_chat_id, source_message_id)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_saved_message_refs_user ON saved_message_refs (user_id, saved_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS saved_message_notes (
      id TEXT PRIMARY KEY,
      install_id TEXT NOT NULL REFERENCES user_circle_installs(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_saved_message_notes_user ON saved_message_notes (user_id, created_at ASC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS user_pinned_message_refs (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      chat_id TEXT NOT NULL,
      message_id TEXT NOT NULL,
      source_mode TEXT NOT NULL DEFAULT 'circle',
      source_target_id TEXT NOT NULL DEFAULT '',
      source_chat_title TEXT NOT NULL DEFAULT '',
      snippet TEXT NOT NULL DEFAULT '',
      sender_label TEXT NOT NULL DEFAULT '',
      pinned_at BIGINT NOT NULL,
      UNIQUE(user_id, chat_id, message_id)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_user_pinned_refs_user ON user_pinned_message_refs (user_id, pinned_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS catalog_item_reviews (
      id TEXT PRIMARY KEY,
      catalog_item_id TEXT NOT NULL REFERENCES circle_catalog_items(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      rating INTEGER NOT NULL CHECK (rating >= 1 AND rating <= 5),
      body TEXT NOT NULL DEFAULT '',
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL,
      UNIQUE(catalog_item_id, user_id)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_catalog_item_reviews_item_created
      ON catalog_item_reviews (catalog_item_id, created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS catalog_item_comments (
      id TEXT PRIMARY KEY,
      catalog_item_id TEXT NOT NULL REFERENCES circle_catalog_items(id) ON DELETE CASCADE,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      body TEXT NOT NULL,
      created_at BIGINT NOT NULL
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_catalog_item_comments_item_created
      ON catalog_item_comments (catalog_item_id, created_at DESC)`
  );

  await seedDefaultCatalogItems();
}

async function getCatalogItemRow(catalogItemId) {
  const row = await one(
    `SELECT c.*, ${CATALOG_STATS_SQL}
       FROM circle_catalog_items c
       ${CATALOG_STATS_JOINS}
      WHERE c.id = ?
      LIMIT 1`,
    [catalogItemId]
  );
  return row;
}

async function listCatalogReviews(catalogItemId, { limit = 40 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(100, Math.max(1, Number(limit) || 40));
  const rows = await many(
    `SELECT r.*, u.display_name
       FROM catalog_item_reviews r
       JOIN users u ON u.id = r.user_id
      WHERE r.catalog_item_id = ?
      ORDER BY r.created_at DESC
      LIMIT ?`,
    [catalogItemId, lim]
  );
  return rows.map(rowToCatalogReview);
}

async function listCatalogComments(catalogItemId, { limit = 60 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(150, Math.max(1, Number(limit) || 60));
  const rows = await many(
    `SELECT c.*, u.display_name
       FROM catalog_item_comments c
       JOIN users u ON u.id = c.user_id
      WHERE c.catalog_item_id = ?
      ORDER BY c.created_at DESC
      LIMIT ?`,
    [catalogItemId, lim]
  );
  return rows.map(rowToCatalogComment);
}

async function getCatalogItemContext(catalogItemId, viewerUserId) {
  await ensureCircleCatalogSchema();
  const row = await getCatalogItemRow(catalogItemId);
  if (!row || row.status !== 'published') {
    const e = new Error('not_found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const item = rowToCatalogItem(row);
  const [reviews, comments] = await Promise.all([
    listCatalogReviews(catalogItemId, { limit: 50 }),
    listCatalogComments(catalogItemId, { limit: 80 }),
  ]);
  let myReview = null;
  if (viewerUserId) {
    const mine = await one(
      `SELECT r.*, u.display_name
         FROM catalog_item_reviews r
         JOIN users u ON u.id = r.user_id
        WHERE r.catalog_item_id = ? AND r.user_id = ?
        LIMIT 1`,
      [catalogItemId, viewerUserId]
    );
    myReview = rowToCatalogReview(mine);
  }
  return { item, reviews, comments, myReview };
}

async function upsertCatalogReview(userId, catalogItemId, input = {}) {
  await ensureCircleCatalogSchema();
  const row = await one(
    `SELECT id, status FROM circle_catalog_items WHERE id = ? LIMIT 1`,
    [catalogItemId]
  );
  if (!row || row.status !== 'published') {
    const e = new Error('not_found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const rating = Math.max(1, Math.min(5, Math.floor(Number(input.rating) || 0)));
  const body = String(input.body || '').trim().slice(0, 2000);
  if (!rating) {
    const e = new Error('bad_request');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const t = now();
  const existing = await one(
    `SELECT id FROM catalog_item_reviews WHERE catalog_item_id = ? AND user_id = ? LIMIT 1`,
    [catalogItemId, userId]
  );
  if (existing) {
    await q(
      `UPDATE catalog_item_reviews SET rating = ?, body = ?, updated_at = ? WHERE id = ?`,
      [rating, body, t, existing.id]
    );
    const updated = await one(
      `SELECT r.*, u.display_name FROM catalog_item_reviews r JOIN users u ON u.id = r.user_id WHERE r.id = ?`,
      [existing.id]
    );
    return rowToCatalogReview(updated);
  }
  const id = newId();
  await q(
    `INSERT INTO catalog_item_reviews (id, catalog_item_id, user_id, rating, body, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, catalogItemId, userId, rating, body, t, t]
  );
  const created = await one(
    `SELECT r.*, u.display_name FROM catalog_item_reviews r JOIN users u ON u.id = r.user_id WHERE r.id = ?`,
    [id]
  );
  return rowToCatalogReview(created);
}

async function postCatalogComment(userId, catalogItemId, bodyRaw) {
  await ensureCircleCatalogSchema();
  const row = await one(
    `SELECT id, status FROM circle_catalog_items WHERE id = ? LIMIT 1`,
    [catalogItemId]
  );
  if (!row || row.status !== 'published') {
    const e = new Error('not_found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  const body = String(bodyRaw || '').trim().slice(0, 2000);
  if (!body) {
    const e = new Error('bad_request');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const id = newId();
  const t = now();
  await q(
    `INSERT INTO catalog_item_comments (id, catalog_item_id, user_id, body, created_at)
     VALUES (?, ?, ?, ?, ?)`,
    [id, catalogItemId, userId, body, t]
  );
  const created = await one(
    `SELECT c.*, u.display_name FROM catalog_item_comments c JOIN users u ON u.id = c.user_id WHERE c.id = ?`,
    [id]
  );
  return rowToCatalogComment(created);
}

async function backfillOfficialPublisherOnCatalog() {
  const publisher = officialPublisherMeta();
  await ensureOfficialPublisherAccount();
  const t = now();
  for (const kind of MART_PUBLISHED_KINDS) {
    const cover = martCoverKey(kind);
    // Only fill covers when missing so R2 / admin-set URLs are never overwritten.
    await q(
      `UPDATE circle_catalog_items SET
          publisher_user_id = ?,
          publisher_display_name = ?,
          publisher_avatar_url = COALESCE(NULLIF(publisher_avatar_url, ''), ?),
          verification_variant = COALESCE(NULLIF(verification_variant, ''), 'company'),
          banner_url = COALESCE(NULLIF(banner_url, ''), ?),
          icon_url = COALESCE(NULLIF(icon_url, ''), ?),
          status = 'published',
          updated_at = ?
        WHERE kind = ?`,
      [publisher.userId, publisher.displayName, publisher.avatarUrl, cover, cover, t, kind]
    );
  }
}

async function seedDefaultCatalogItems() {
  const publisher = officialPublisherMeta();
  await ensureOfficialPublisherAccount();
  const t = now();
  for (const item of DEFAULT_CATALOG) {
    const existing = await one(
      `SELECT id, status FROM circle_catalog_items WHERE slug = ? OR kind = ? LIMIT 1`,
      [item.slug, item.kind]
    );
    if (existing) continue;
    await q(
      `INSERT INTO circle_catalog_items (
          id, slug, title, description, icon_url, banner_url, kind, status,
          config_schema_json, sort_order, publisher_user_id, publisher_display_name,
          publisher_avatar_url, verification_variant, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'published', '{}', ?, ?, ?, ?, 'company', ?, ?)`,
      [
        newId(),
        item.slug,
        item.title,
        item.description,
        item.iconUrl || martCoverKey(item.kind),
        item.bannerUrl || martCoverKey(item.kind),
        item.kind,
        item.sortOrder,
        publisher.userId,
        publisher.displayName,
        CIRCLE_OFFICIAL_AVATAR_KEY,
        t,
        t,
      ]
    );
  }
  await backfillOfficialPublisherOnCatalog();
}

async function ensureSaveMessagesCatalogPublished() {
  await ensureCircleCatalogSchema();
  const saveSlug = 'save-messages';
  const row = await one(`SELECT id, status FROM circle_catalog_items WHERE slug = ? LIMIT 1`, [saveSlug]);
  const t = now();
  if (!row) {
    const def = DEFAULT_CATALOG.find((d) => d.slug === saveSlug);
    if (!def) return null;
    const id = newId();
    await q(
      `INSERT INTO circle_catalog_items (
          id, slug, title, description, icon_url, banner_url, kind, status, config_schema_json, sort_order, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, 'published', '{}', ?, ?, ?)`,
      [
        id,
        def.slug,
        def.title,
        def.description,
        def.iconUrl || null,
        def.bannerUrl || null,
        def.kind,
        def.sortOrder,
        t,
        t,
      ]
    );
    return adminGetCatalogItem(id);
  }
  await q(
    `UPDATE circle_catalog_items SET
        status = 'published',
        banner_url = COALESCE(NULLIF(banner_url, ''), ?),
        icon_url = COALESCE(NULLIF(icon_url, ''), ?),
        updated_at = ?
      WHERE id = ?`,
    [SAVE_MESSAGES_BANNER_KEY, SAVE_MESSAGES_BANNER_KEY, t, row.id]
  );
  return adminGetCatalogItem(row.id);
}

async function listPublishedCatalog() {
  await ensureCircleCatalogSchema();
  await ensureSaveMessagesCatalogPublished();
  await backfillOfficialPublisherOnCatalog();
  const placeholders = MART_PUBLISHED_KINDS.map(() => '?').join(', ');
  const rows = await many(
    `SELECT c.*, ${CATALOG_STATS_SQL}
       FROM circle_catalog_items c
       ${CATALOG_STATS_JOINS}
      WHERE c.status = 'published' AND c.kind IN (${placeholders})
      ORDER BY c.sort_order ASC, c.created_at ASC`,
    MART_PUBLISHED_KINDS
  );
  return rows.map(rowToCatalogItem);
}

async function listTrendingCatalog({ limit = 12 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(50, Math.max(1, Number(limit) || 12));
  const placeholders = MART_PUBLISHED_KINDS.map(() => '?').join(', ');
  const rows = await many(
    `SELECT c.*, ${CATALOG_STATS_SQL}
       FROM circle_catalog_items c
       ${CATALOG_STATS_JOINS}
      WHERE c.status = 'published' AND c.kind IN (${placeholders})
      ORDER BY install_count DESC, avg_rating DESC, c.sort_order ASC
      LIMIT ?`,
    [...MART_PUBLISHED_KINDS, lim]
  );
  return rows.map(rowToCatalogItem);
}

async function adminListCatalog({ status } = {}) {
  await ensureCircleCatalogSchema();
  const st = status ? normalizeStatus(status) : null;
  const rows = st
    ? await many(
        `SELECT * FROM circle_catalog_items WHERE status = ? ORDER BY sort_order ASC, created_at DESC`,
        [st]
      )
    : await many(`SELECT * FROM circle_catalog_items ORDER BY sort_order ASC, created_at DESC`);
  return rows.map(rowToCatalogItem);
}

async function adminGetCatalogItem(id) {
  await ensureCircleCatalogSchema();
  const row = await one(`SELECT * FROM circle_catalog_items WHERE id = ? LIMIT 1`, [id]);
  return rowToCatalogItem(row);
}

async function adminUpsertCatalogItem(adminId, input) {
  await ensureCircleCatalogSchema();
  const kind = normalizeKind(input.kind);
  if (!kind) {
    const e = new Error('bad_kind');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const title = String(input.title || '').trim().slice(0, 120);
  if (title.length < 2) {
    const e = new Error('bad_title');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const slug =
    String(input.slug || title)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 64) || kind;
  const t = now();
  const existingId = input.id ? String(input.id).trim() : null;
  if (existingId) {
    await q(
      `UPDATE circle_catalog_items SET
          slug = ?, title = ?, description = ?, icon_url = ?, banner_url = ?,
          kind = ?, status = ?, config_schema_json = ?, sort_order = ?, updated_at = ?
        WHERE id = ?`,
      [
        slug,
        title,
        String(input.description || '').trim().slice(0, 4000),
        input.iconUrl ? String(input.iconUrl) : null,
        input.bannerUrl ? String(input.bannerUrl) : null,
        kind,
        normalizeStatus(input.status || 'draft'),
        JSON.stringify(input.configSchema && typeof input.configSchema === 'object' ? input.configSchema : {}),
        Number(input.sortOrder) || 0,
        t,
        existingId,
      ]
    );
    return adminGetCatalogItem(existingId);
  }
  const id = newId();
  await q(
    `INSERT INTO circle_catalog_items (
        id, slug, title, description, icon_url, banner_url, kind, status,
        config_schema_json, sort_order, created_by_admin_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      slug,
      title,
      String(input.description || '').trim().slice(0, 4000),
      input.iconUrl ? String(input.iconUrl) : null,
      input.bannerUrl ? String(input.bannerUrl) : null,
      kind,
      normalizeStatus(input.status || 'draft'),
      JSON.stringify(input.configSchema && typeof input.configSchema === 'object' ? input.configSchema : {}),
      Number(input.sortOrder) || 0,
      adminId ? String(adminId) : null,
      t,
      t,
    ]
  );
  return adminGetCatalogItem(id);
}

/**
 * Sets the cover (banner + icon) for a catalog item by kind. Used by the cover
 * upload/seed script so covers live in the DB (admin-editable) instead of only
 * bundled `mart:` keys. Pass a real https URL (e.g. R2 public URL).
 */
async function setCatalogCoverByKind(kind, coverUrl) {
  const normalizedKind = normalizeKind(kind);
  const url = String(coverUrl || '').trim();
  if (!normalizedKind || !url) return false;
  await ensureCircleCatalogSchema();
  const res = await q(
    `UPDATE circle_catalog_items SET banner_url = ?, icon_url = ?, updated_at = ? WHERE kind = ?`,
    [url, url, now(), normalizedKind]
  );
  return res != null;
}

async function adminSetCatalogStatus(id, status) {
  await ensureCircleCatalogSchema();
  const st = normalizeStatus(status);
  const t = now();
  await q(`UPDATE circle_catalog_items SET status = ?, updated_at = ? WHERE id = ?`, [st, t, id]);
  return adminGetCatalogItem(id);
}

async function getInstallByKind(userId, kind) {
  await ensureCircleCatalogSchema();
  const row = await one(
    `SELECT i.*, c.title AS catalog_title, c.slug AS catalog_slug
       FROM user_circle_installs i
       JOIN circle_catalog_items c ON c.id = i.catalog_item_id
      WHERE i.user_id = ? AND i.kind = ?
      LIMIT 1`,
    [userId, kind]
  );
  return rowToInstall(row);
}

async function listMyInstalls(userId) {
  await ensureCircleCatalogSchema();
  const rows = await many(
    `SELECT i.*, c.title AS catalog_title, c.slug AS catalog_slug
       FROM user_circle_installs i
       JOIN circle_catalog_items c ON c.id = i.catalog_item_id
      WHERE i.user_id = ?
      ORDER BY i.installed_at DESC`,
    [userId]
  );
  return rows.map(rowToInstall);
}

async function installCatalogItem(userId, catalogItemId, config = {}) {
  await ensureCircleCatalogSchema();
  const uid = String(userId || '').trim();
  const catalog = await one(`SELECT * FROM circle_catalog_items WHERE id = ? LIMIT 1`, [catalogItemId]);
  const item = rowToCatalogItem(catalog);
  if (!item || item.status !== 'published') {
    const e = new Error('not_found');
    e.code = 'NOT_FOUND';
    throw e;
  }

  const existing = await getInstallByKind(uid, item.kind);
  if (existing) {
    return { install: existing, created: false };
  }

  const t = now();
  const installId = newId();
  let privateCircleId = null;
  let title = item.title;
  const cfg = config && typeof config === 'object' ? config : {};

  if (item.kind === 'family') {
    const pc = await privateCircleService.createPrivateCircle(uid, {
      title: String(cfg.familyName || cfg.title || 'Family Circle').trim().slice(0, 80) || 'Family Circle',
      description: String(cfg.description || item.description).slice(0, 2000),
      groupType: 'family_group',
      category: 'social',
      visibility: 'private',
    });
    privateCircleId = pc.privateCircleId;
    title = String(cfg.familyName || cfg.title || 'Family Circle').trim().slice(0, 80) || 'Family Circle';
  } else if (item.kind === 'class_study') {
    const pc = await privateCircleService.createPrivateCircle(uid, {
      title: String(cfg.className || cfg.title || 'Class Circle').trim().slice(0, 80) || 'Class Circle',
      description: String(cfg.description || item.description).slice(0, 2000),
      groupType: 'study_group',
      category: 'education',
      visibility: cfg.visibility === 'invite_only' ? 'invite_only' : 'private',
    });
    privateCircleId = pc.privateCircleId;
    title = String(cfg.className || cfg.title || 'Class Circle').trim().slice(0, 80) || 'Class Circle';
  } else if (item.kind === 'web_console') {
    Object.assign(cfg, {
      linkGuardEnabled: true,
      preferWebConsole: true,
      linkPromptVersion: 1,
    });
  } else if (cfg.title) {
    title = String(cfg.title).trim().slice(0, 120) || title;
  }

  await q(
    `INSERT INTO user_circle_installs (
        id, user_id, catalog_item_id, kind, private_circle_id, title, config_json, installed_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      installId,
      uid,
      item.id,
      item.kind,
      privateCircleId,
      title,
      JSON.stringify(cfg),
      t,
    ]
  );

  const install = await one(
    `SELECT i.*, c.title AS catalog_title, c.slug AS catalog_slug
       FROM user_circle_installs i
       JOIN circle_catalog_items c ON c.id = i.catalog_item_id
      WHERE i.id = ? LIMIT 1`,
    [installId]
  );
  return { install: rowToInstall(install), created: true };
}

async function uninstallCatalogItem(userId, catalogItemId) {
  await ensureCircleCatalogSchema();
  const uid = String(userId || '').trim();
  const existing = await one(
    `SELECT id FROM user_circle_installs WHERE user_id = ? AND catalog_item_id = ? LIMIT 1`,
    [uid, catalogItemId]
  );
  if (!existing) {
    const e = new Error('not_found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  await q(`DELETE FROM user_circle_installs WHERE id = ?`, [existing.id]);
  return { removed: true };
}

async function refreshCatalogInstall(userId, catalogItemId) {
  await ensureCircleCatalogSchema();
  const uid = String(userId || '').trim();
  const existing = await one(
    `SELECT id FROM user_circle_installs WHERE user_id = ? AND catalog_item_id = ? LIMIT 1`,
    [uid, catalogItemId]
  );
  if (!existing) {
    const e = new Error('not_found');
    e.code = 'NOT_FOUND';
    throw e;
  }
  await q(`UPDATE user_circle_installs SET installed_at = ? WHERE id = ?`, [now(), existing.id]);
  const install = await one(
    `SELECT i.*, c.title AS catalog_title, c.slug AS catalog_slug
       FROM user_circle_installs i
       JOIN circle_catalog_items c ON c.id = i.catalog_item_id
      WHERE i.id = ? LIMIT 1`,
    [existing.id]
  );
  return { install: rowToInstall(install) };
}

async function saveMessageRef(userId, payload) {
  await ensureCircleCatalogSchema();
  const install = await getInstallByKind(userId, 'save_messages');
  if (!install) {
    const e = new Error('no_install');
    e.code = 'NO_INSTALL';
    throw e;
  }
  const chatId = String(payload.sourceChatId || '').trim();
  const messageId = String(payload.sourceMessageId || '').trim();
  if (!chatId || !messageId) {
    const e = new Error('bad_request');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const t = now();
  const existing = await one(
    `SELECT id FROM saved_message_refs
      WHERE user_id = ? AND source_chat_id = ? AND source_message_id = ? LIMIT 1`,
    [userId, chatId, messageId]
  );
  if (existing) {
    const row = await one(`SELECT * FROM saved_message_refs WHERE id = ? LIMIT 1`, [existing.id]);
    return rowToSavedRef(row);
  }
  const id = newId();
  await q(
    `INSERT INTO saved_message_refs (
        id, install_id, user_id, source_chat_id, source_message_id,
        source_mode, source_target_id, source_chat_title, snippet, sender_label, saved_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      install.id,
      userId,
      chatId,
      messageId,
      String(payload.sourceMode || 'circle').slice(0, 24),
      String(payload.sourceTargetId || '').slice(0, 128),
      String(payload.sourceChatTitle || '').slice(0, 200),
      String(payload.snippet || '').slice(0, 2000),
      String(payload.senderLabel || '').slice(0, 120),
      t,
    ]
  );
  const row = await one(`SELECT * FROM saved_message_refs WHERE id = ? LIMIT 1`, [id]);
  return rowToSavedRef(row);
}

async function listSavedMessageRefs(userId, { limit = 80 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(200, Math.max(1, Number(limit) || 80));
  const rows = await many(
    `SELECT * FROM saved_message_refs WHERE user_id = ? ORDER BY saved_at DESC LIMIT ?`,
    [userId, lim]
  );
  return rows.map(rowToSavedRef);
}

function rowToSavedNote(r) {
  if (!r) return null;
  return {
    kind: 'note',
    id: String(r.id),
    installId: String(r.install_id),
    userId: String(r.user_id),
    body: String(r.body || ''),
    createdAt: Number(r.created_at || 0),
  };
}

async function listSavedMessageNotes(userId, { limit = 200 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(500, Math.max(1, Number(limit) || 200));
  const rows = await many(
    `SELECT * FROM saved_message_notes WHERE user_id = ? ORDER BY created_at ASC LIMIT ?`,
    [userId, lim]
  );
  return rows.map(rowToSavedNote);
}

/** Chronological feed of saved refs + personal notes (Telegram Saved Messages style). */
async function listSavedMessagesFeed(userId, { limit = 120 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(200, Math.max(1, Number(limit) || 120));
  const refRows = await many(
    `SELECT * FROM saved_message_refs WHERE user_id = ? ORDER BY saved_at ASC`,
    [userId]
  );
  const noteRows = await many(
    `SELECT * FROM saved_message_notes WHERE user_id = ? ORDER BY created_at ASC`,
    [userId]
  );
  const items = [
    ...refRows.map((r) => ({ kind: 'ref', ...rowToSavedRef(r) })),
    ...noteRows.map((r) => rowToSavedNote(r)),
  ].sort((a, b) => {
    const ta = a.kind === 'ref' ? a.savedAt : a.createdAt;
    const tb = b.kind === 'ref' ? b.savedAt : b.createdAt;
    return ta - tb;
  });
  if (items.length <= lim) return items;
  return items.slice(items.length - lim);
}

async function postSavedMessageNote(userId, body) {
  await ensureCircleCatalogSchema();
  const install = await getInstallByKind(userId, 'save_messages');
  if (!install) {
    const e = new Error('no_install');
    e.code = 'NO_INSTALL';
    throw e;
  }
  const text = String(body || '').trim();
  if (!text) {
    const e = new Error('bad_request');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const id = newId();
  const t = now();
  await q(
    `INSERT INTO saved_message_notes (id, install_id, user_id, body, created_at) VALUES (?, ?, ?, ?, ?)`,
    [id, install.id, userId, text.slice(0, 8000), t]
  );
  const row = await one(`SELECT * FROM saved_message_notes WHERE id = ? LIMIT 1`, [id]);
  return rowToSavedNote(row);
}

async function pinMessageRef(userId, payload) {
  await ensureCircleCatalogSchema();
  const chatId = String(payload.chatId || '').trim();
  const messageId = String(payload.messageId || '').trim();
  if (!chatId || !messageId) {
    const e = new Error('bad_request');
    e.code = 'BAD_REQUEST';
    throw e;
  }
  const t = now();
  const existing = await one(
    `SELECT id FROM user_pinned_message_refs
      WHERE user_id = ? AND chat_id = ? AND message_id = ? LIMIT 1`,
    [userId, chatId, messageId]
  );
  if (existing) {
    const row = await one(`SELECT * FROM user_pinned_message_refs WHERE id = ? LIMIT 1`, [existing.id]);
    return rowToPinnedRef(row);
  }
  const id = newId();
  await q(
    `INSERT INTO user_pinned_message_refs (
        id, user_id, chat_id, message_id, source_mode, source_target_id,
        source_chat_title, snippet, sender_label, pinned_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      userId,
      chatId,
      messageId,
      String(payload.sourceMode || 'circle').slice(0, 24),
      String(payload.sourceTargetId || '').slice(0, 128),
      String(payload.sourceChatTitle || '').slice(0, 200),
      String(payload.snippet || '').slice(0, 2000),
      String(payload.senderLabel || '').slice(0, 120),
      t,
    ]
  );
  const row = await one(`SELECT * FROM user_pinned_message_refs WHERE id = ? LIMIT 1`, [id]);
  return rowToPinnedRef(row);
}

async function unpinMessageRef(userId, { chatId, messageId }) {
  await ensureCircleCatalogSchema();
  await q(
    `DELETE FROM user_pinned_message_refs
      WHERE user_id = ? AND chat_id = ? AND message_id = ?`,
    [userId, String(chatId), String(messageId)]
  );
  return { ok: true };
}

async function listPinnedMessageRefs(userId, { limit = 80 } = {}) {
  await ensureCircleCatalogSchema();
  const lim = Math.min(200, Math.max(1, Number(limit) || 80));
  const rows = await many(
    `SELECT * FROM user_pinned_message_refs WHERE user_id = ? ORDER BY pinned_at DESC LIMIT ?`,
    [userId, lim]
  );
  return rows.map(rowToPinnedRef);
}

async function isMessagePinned(userId, chatId, messageId) {
  await ensureCircleCatalogSchema();
  const row = await one(
    `SELECT id FROM user_pinned_message_refs
      WHERE user_id = ? AND chat_id = ? AND message_id = ? LIMIT 1`,
    [userId, chatId, messageId]
  );
  return Boolean(row);
}

async function ensureCircleDropsManagerInstall(userId, { circleId, slug, title }) {
  await ensureCircleCatalogSchema();
  const uid = String(userId || '').trim();
  const cid = String(circleId || '').trim();
  if (!uid || !cid) return null;

  let catalog = await one(
    `SELECT id, title FROM circle_catalog_items WHERE kind = 'circle_manager' AND status = 'published' LIMIT 1`
  );
  if (!catalog) {
    await seedDefaultCatalogItems();
    catalog = await one(
      `SELECT id, title FROM circle_catalog_items WHERE kind = 'circle_manager' AND status = 'published' LIMIT 1`
    );
  }
  if (!catalog?.id) return null;

  const entry = {
    circleId: cid,
    slug: String(slug || '').trim() || cid,
    title: String(title || '').trim().slice(0, 120) || 'Circle',
  };

  const existing = await getInstallByKind(uid, 'circle_manager');
  if (!existing) {
    const out = await installCatalogItem(uid, catalog.id, {
      title: 'Circle Drops',
      managedCircles: [entry],
    });
    return out.install;
  }

  const cfg = existing.config && typeof existing.config === 'object' ? existing.config : {};
  const list = Array.isArray(cfg.managedCircles) ? cfg.managedCircles : [];
  if (!list.some((c) => String(c.circleId) === cid)) {
    list.push(entry);
    await q(`UPDATE user_circle_installs SET config_json = ?, title = ? WHERE id = ?`, [
      JSON.stringify({ ...cfg, managedCircles: list }),
      'Circle Drops',
      existing.id,
    ]);
  }
  return getInstallByKind(uid, 'circle_manager');
}

module.exports = {
  CIRCLE_KINDS,
  ensureCircleCatalogSchema,
  listPublishedCatalog,
  listTrendingCatalog,
  getCatalogItemContext,
  upsertCatalogReview,
  postCatalogComment,
  listCatalogReviews,
  listCatalogComments,
  adminListCatalog,
  adminGetCatalogItem,
  adminUpsertCatalogItem,
  adminSetCatalogStatus,
  setCatalogCoverByKind,
  listMyInstalls,
  getInstallByKind,
  installCatalogItem,
  uninstallCatalogItem,
  refreshCatalogInstall,
  saveMessageRef,
  listSavedMessageRefs,
  listSavedMessagesFeed,
  postSavedMessageNote,
  pinMessageRef,
  unpinMessageRef,
  listPinnedMessageRefs,
  isMessagePinned,
  normalizeKind,
  normalizeStatus,
  ensureSaveMessagesCatalogPublished,
  ensureCircleDropsManagerInstall,
};
