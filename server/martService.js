const { one, many, q } = require('./db');
const { userHasFeature } = require('./billing/entitlements');

const FREE_LISTING_LIMIT = 5;
const FEATURE_MART_UNLIMITED = 'feat-mart-unlimited';

const LISTING_TYPES = new Set([
  'apps',
  'digital',
  'physical',
  'freelance',
  'skills',
  'services',
  'games',
  'tools',
  'assets',
  'templates',
  'other',
]);

const LISTING_STATUSES = new Set(['pending', 'approved', 'rejected']);

function normalizeListingType(raw) {
  const t = typeof raw === 'string' ? raw.trim().toLowerCase() : 'other';
  return LISTING_TYPES.has(t) ? t : 'other';
}

function normalizeStatus(raw) {
  const s = typeof raw === 'string' ? raw.trim().toLowerCase() : 'pending';
  return LISTING_STATUSES.has(s) ? s : 'pending';
}

function parseJsonArray(raw) {
  try {
    const parsed = JSON.parse(raw || '[]');
    return Array.isArray(parsed) ? parsed.map((x) => String(x)) : [];
  } catch {
    return [];
  }
}

async function ensureMartSchema() {
  await q(`
    CREATE TABLE IF NOT EXISTS creator_listings (
      id TEXT PRIMARY KEY,
      builder_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      circle_id TEXT,
      circle_title TEXT,
      listing_type TEXT NOT NULL DEFAULT 'other',
      title TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      media_url TEXT NOT NULL DEFAULT '',
      images_json TEXT NOT NULL DEFAULT '[]',
      price_cents INTEGER,
      compare_at_cents INTEGER,
      external_link TEXT,
      delivery_note TEXT NOT NULL DEFAULT '',
      tags_json TEXT NOT NULL DEFAULT '[]',
      status TEXT NOT NULL DEFAULT 'pending',
      is_active SMALLINT NOT NULL DEFAULT 1,
      is_featured SMALLINT NOT NULL DEFAULT 0,
      view_count INTEGER NOT NULL DEFAULT 0,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
  const alters = [
    ['images_json', `TEXT NOT NULL DEFAULT '[]'`],
    ['compare_at_cents', 'INTEGER'],
    ['external_link', 'TEXT'],
    ['delivery_note', `TEXT NOT NULL DEFAULT ''`],
    ['status', `TEXT NOT NULL DEFAULT 'pending'`],
    ['is_featured', 'SMALLINT NOT NULL DEFAULT 0'],
    ['view_count', 'INTEGER NOT NULL DEFAULT 0'],
  ];
  for (const [col, type] of alters) {
    try {
      await q(`ALTER TABLE creator_listings ADD COLUMN ${col} ${type}`);
    } catch {
      /* column exists */
    }
  }
  await q(
    `CREATE INDEX IF NOT EXISTS idx_creator_listings_active_created ON creator_listings (is_active, created_at DESC)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_creator_listings_builder ON creator_listings (builder_user_id, created_at DESC)`
  );
  await q(
    `CREATE INDEX IF NOT EXISTS idx_creator_listings_status ON creator_listings (status, is_active, created_at DESC)`
  );

  await q(`
    CREATE TABLE IF NOT EXISTS mart_seller_accounts (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      payout_provider TEXT NOT NULL DEFAULT 'stripe',
      connect_account_id TEXT,
      connect_status TEXT NOT NULL DEFAULT 'none',
      card_last4 TEXT,
      card_brand TEXT,
      onboarding_url TEXT,
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);

  await q(`
    CREATE TABLE IF NOT EXISTS mart_orders (
      id TEXT PRIMARY KEY,
      listing_id TEXT NOT NULL REFERENCES creator_listings(id) ON DELETE CASCADE,
      buyer_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      seller_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      amount_cents INTEGER NOT NULL,
      currency TEXT NOT NULL DEFAULT 'USD',
      status TEXT NOT NULL DEFAULT 'pending',
      payment_ref TEXT,
      meta_json TEXT NOT NULL DEFAULT '{}',
      created_at BIGINT NOT NULL,
      updated_at BIGINT NOT NULL
    )
  `);
}

function rowToListing(row, builderName, builderAvatarUrl) {
  const images = parseJsonArray(row.images_json);
  const primaryImage = row.media_url || images[0] || '';
  return {
    id: row.id,
    title: row.title,
    description: row.description || '',
    mediaUrl: primaryImage,
    images: images.length ? images : primaryImage ? [primaryImage] : [],
    price: row.price_cents != null ? row.price_cents / 100 : null,
    compareAt: row.compare_at_cents != null ? row.compare_at_cents / 100 : null,
    builderUserId: row.builder_user_id,
    builderName: builderName || null,
    builderAvatarUrl: builderAvatarUrl || null,
    circleId: row.circle_id || null,
    circleTitle: row.circle_title || null,
    type: row.listing_type || 'other',
    tags: parseJsonArray(row.tags_json),
    externalLink: row.external_link || null,
    deliveryNote: row.delivery_note || '',
    status: row.status || 'pending',
    isFeatured: Boolean(row.is_featured),
    viewCount: Number(row.view_count || 0),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function sellerHasUnlimitedListings(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return false;
  if (await userHasFeature(uid, FEATURE_MART_UNLIMITED)) return true;
  const user = await one(`SELECT creator_verified FROM users WHERE id = ?`, [uid]);
  if (user && Number(user.creator_verified) === 1) return true;
  return false;
}

async function countActiveListings(userId) {
  const row = await one(
    `SELECT COUNT(*) AS c FROM creator_listings WHERE builder_user_id = ? AND is_active = 1 AND status != 'rejected'`,
    [userId]
  );
  return Number(row?.c || 0);
}

async function getSellerQuota(userId) {
  const unlimited = await sellerHasUnlimitedListings(userId);
  const used = await countActiveListings(userId);
  return {
    used,
    limit: unlimited ? null : FREE_LISTING_LIMIT,
    unlimited,
    canCreateMore: unlimited || used < FREE_LISTING_LIMIT,
    upgradeRequired: !unlimited && used >= FREE_LISTING_LIMIT,
    upgradeFeatureId: FEATURE_MART_UNLIMITED,
    upgradePriceUsd: 10,
    upgradeLabel: 'Creator Studio — $10/month',
  };
}

async function listPublicListings({ type, limit = 40, featuredOnly = false }) {
  await ensureMartSchema();
  const params = [];
  let where = `l.is_active = 1 AND l.status = 'approved'`;
  if (featuredOnly) where += ` AND l.is_featured = 1`;
  if (type) {
    where += ` AND l.listing_type = ?`;
    params.push(normalizeListingType(type));
  }
  params.push(Math.min(80, Math.max(1, limit)));
  const rows = await many(
    `SELECT l.*, u.display_name AS builder_display_name, u.avatar_url AS builder_avatar_url
       FROM creator_listings l
       LEFT JOIN users u ON u.id = l.builder_user_id
      WHERE ${where}
      ORDER BY l.is_featured DESC, l.created_at DESC
      LIMIT ?`,
    params
  );
  return rows.map((r) => rowToListing(r, r.builder_display_name, r.builder_avatar_url));
}

async function getListingById(listingId, { incrementView = false } = {}) {
  await ensureMartSchema();
  const row = await one(
    `SELECT l.*, u.display_name AS builder_display_name, u.avatar_url AS builder_avatar_url
       FROM creator_listings l
       LEFT JOIN users u ON u.id = l.builder_user_id
      WHERE l.id = ? AND l.is_active = 1`,
    [listingId]
  );
  if (!row) return null;
  if (incrementView) {
    await q(`UPDATE creator_listings SET view_count = view_count + 1 WHERE id = ?`, [listingId]);
    row.view_count = Number(row.view_count || 0) + 1;
  }
  return rowToListing(row, row.builder_display_name, row.builder_avatar_url);
}

async function listMyListings(userId) {
  await ensureMartSchema();
  const rows = await many(
    `SELECT l.*, u.display_name AS builder_display_name, u.avatar_url AS builder_avatar_url
       FROM creator_listings l
       LEFT JOIN users u ON u.id = l.builder_user_id
      WHERE l.builder_user_id = ? AND l.is_active = 1
      ORDER BY l.created_at DESC
      LIMIT 100`,
    [userId]
  );
  return rows.map((r) => rowToListing(r, r.builder_display_name, r.builder_avatar_url));
}

async function createListing(userId, body) {
  await ensureMartSchema();
  const quota = await getSellerQuota(userId);
  if (!quota.canCreateMore) {
    const err = new Error('LISTING_LIMIT');
    err.code = 'LISTING_LIMIT';
    err.quota = quota;
    throw err;
  }

  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (!title || title.length > 140) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }

  const description = typeof body.description === 'string' ? body.description.trim().slice(0, 8000) : '';
  const mediaUrl = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim().slice(0, 2048) : '';
  const images = Array.isArray(body.images)
    ? body.images.map((u) => String(u).trim()).filter(Boolean).slice(0, 8)
    : mediaUrl
      ? [mediaUrl]
      : [];
  const circleId = typeof body.circleId === 'string' ? body.circleId.trim().slice(0, 120) : null;
  const circleTitle = typeof body.circleTitle === 'string' ? body.circleTitle.trim().slice(0, 120) : null;
  const listingType = normalizeListingType(body.type);
  const tags = Array.isArray(body.tags)
    ? body.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 16)
    : [];
  const externalLink = typeof body.externalLink === 'string' ? body.externalLink.trim().slice(0, 2048) : null;
  const deliveryNote =
    typeof body.deliveryNote === 'string'
      ? body.deliveryNote.trim().slice(0, 500)
      : 'Digital delivery or local pickup — Circle does not ship physical items.';

  let priceCents = null;
  if (body.price != null && body.price !== '') {
    const p = Number(body.price);
    if (Number.isFinite(p) && p >= 0) priceCents = Math.round(p * 100);
  }
  let compareAtCents = null;
  if (body.compareAt != null && body.compareAt !== '') {
    const p = Number(body.compareAt);
    if (Number.isFinite(p) && p >= 0) compareAtCents = Math.round(p * 100);
  }

  const now = Date.now();
  const id = `ml-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
  await q(
    `INSERT INTO creator_listings (
      id, builder_user_id, circle_id, circle_title, listing_type,
      title, description, media_url, images_json, price_cents, compare_at_cents,
      external_link, delivery_note, tags_json, status, is_active, is_featured,
      view_count, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 1, 0, 0, ?, ?)`,
    [
      id,
      userId,
      circleId,
      circleTitle,
      listingType,
      title,
      description,
      mediaUrl || images[0] || '',
      JSON.stringify(images),
      priceCents,
      compareAtCents,
      externalLink,
      deliveryNote,
      JSON.stringify(tags),
      now,
      now,
    ]
  );
  return getListingById(id);
}

async function getSellerAccount(userId) {
  await ensureMartSchema();
  const row = await one(`SELECT * FROM mart_seller_accounts WHERE user_id = ?`, [userId]);
  if (!row) {
    return {
      userId,
      connectStatus: 'none',
      cardLast4: null,
      cardBrand: null,
      payoutsEnabled: false,
    };
  }
  return {
    userId,
    connectStatus: row.connect_status || 'none',
    connectAccountId: row.connect_account_id || null,
    cardLast4: row.card_last4 || null,
    cardBrand: row.card_brand || null,
    payoutsEnabled: row.connect_status === 'active',
    onboardingUrl: row.onboarding_url || null,
  };
}

async function startSellerConnect(userId) {
  await ensureMartSchema();
  const now = Date.now();
  const existing = await one(`SELECT * FROM mart_seller_accounts WHERE user_id = ?`, [userId]);
  const onboardingUrl =
    process.env.STRIPE_CONNECT_ONBOARDING_URL ||
    `${process.env.PUBLIC_APP_URL || 'https://circle.app'}/seller/onboarding?user=${encodeURIComponent(userId)}`;

  if (existing) {
    await q(`UPDATE mart_seller_accounts SET onboarding_url = ?, updated_at = ? WHERE user_id = ?`, [
      onboardingUrl,
      now,
      userId,
    ]);
  } else {
    await q(
      `INSERT INTO mart_seller_accounts (user_id, connect_status, onboarding_url, created_at, updated_at)
       VALUES (?, 'pending', ?, ?, ?)`,
      [userId, onboardingUrl, now, now]
    );
  }
  return { onboardingUrl, message: 'Connect your debit card — payments go directly to you. Circle takes 0%.' };
}

async function completeSellerConnectDemo(userId, { last4 = '4242', brand = 'visa' } = {}) {
  await ensureMartSchema();
  const now = Date.now();
  const existing = await one(`SELECT user_id FROM mart_seller_accounts WHERE user_id = ?`, [userId]);
  if (existing) {
    await q(
      `UPDATE mart_seller_accounts
          SET connect_status = 'active', card_last4 = ?, card_brand = ?, updated_at = ?
        WHERE user_id = ?`,
      [last4, brand, now, userId]
    );
  } else {
    await q(
      `INSERT INTO mart_seller_accounts (user_id, connect_status, card_last4, card_brand, created_at, updated_at)
       VALUES (?, 'active', ?, ?, ?, ?)`,
      [userId, last4, brand, now, now]
    );
  }
  return getSellerAccount(userId);
}

async function adminListListings({ status, limit = 100 } = {}) {
  await ensureMartSchema();
  const params = [];
  let where = '1=1';
  if (status) {
    where += ' AND l.status = ?';
    params.push(normalizeStatus(status));
  }
  params.push(Math.min(200, Math.max(1, limit)));
  const rows = await many(
    `SELECT l.*, u.display_name AS builder_display_name, u.avatar_url AS builder_avatar_url
       FROM creator_listings l
       LEFT JOIN users u ON u.id = l.builder_user_id
      WHERE ${where}
      ORDER BY l.created_at DESC
      LIMIT ?`,
    params
  );
  return rows.map((r) => rowToListing(r, r.builder_display_name, r.builder_avatar_url));
}

async function adminModerateListing(listingId, action, adminUserId) {
  await ensureMartSchema();
  const now = Date.now();
  const listing = await one(`SELECT id FROM creator_listings WHERE id = ?`, [listingId]);
  if (!listing) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (action === 'approve') {
    await q(`UPDATE creator_listings SET status = 'approved', updated_at = ? WHERE id = ?`, [now, listingId]);
  } else if (action === 'reject') {
    await q(`UPDATE creator_listings SET status = 'rejected', is_active = 0, updated_at = ? WHERE id = ?`, [
      now,
      listingId,
    ]);
  } else if (action === 'feature') {
    await q(`UPDATE creator_listings SET is_featured = 1, updated_at = ? WHERE id = ?`, [now, listingId]);
  } else if (action === 'unfeature') {
    await q(`UPDATE creator_listings SET is_featured = 0, updated_at = ? WHERE id = ?`, [now, listingId]);
  } else if (action === 'deactivate') {
    await q(`UPDATE creator_listings SET is_active = 0, updated_at = ? WHERE id = ?`, [now, listingId]);
  } else {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  return getListingById(listingId);
}

module.exports = {
  FREE_LISTING_LIMIT,
  FEATURE_MART_UNLIMITED,
  LISTING_TYPES,
  ensureMartSchema,
  normalizeListingType,
  rowToListing,
  sellerHasUnlimitedListings,
  getSellerQuota,
  listPublicListings,
  getListingById,
  listMyListings,
  createListing,
  getSellerAccount,
  startSellerConnect,
  completeSellerConnectDemo,
  adminListListings,
  adminModerateListing,
};
