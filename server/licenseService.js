const crypto = require('crypto');
const { one, many, q } = require('./db');

function now() {
  return Date.now();
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(String(input || ''), 'utf8').digest('hex');
}

/** Canonical feature catalog (keep in sync with circle-home `pricing-catalog.js`). */
const FEATURE_CATALOG = {
  'feat-voice-core': { title: 'Voice rooms (core)', priceLkr: 4500 },
  'feat-voice-hd': { title: 'HD voice tier', priceLkr: 2200 },
  'feat-ai-eddie': { title: 'Rivenn AI pack', priceLkr: 3800 },
  'feat-translate': { title: 'Live translation add-on', priceLkr: 2900 },
  'feat-moderation': { title: 'Moderation toolkit', priceLkr: 2400 },
  'feat-branding': { title: 'White-label branding', priceLkr: 5200 },
  'feat-mart-unlimited': { title: 'Creator Studio Mart — unlimited listings', priceLkr: 3000 },
};

const PACKAGE_CATALOG = {
  'pkg-starter': {
    title: 'Starter pack',
    featureIds: ['feat-voice-core', 'feat-ai-eddie'],
    priceLkr: 6800,
  },
  'pkg-pro': {
    title: 'Pro pack',
    featureIds: ['feat-voice-core', 'feat-voice-hd', 'feat-ai-eddie', 'feat-translate'],
    priceLkr: 11500,
  },
  'pkg-creator-studio': {
    title: 'Creator Studio ($10/mo)',
    featureIds: ['feat-mart-unlimited', 'feat-moderation', 'feat-branding'],
    priceLkr: 3000,
  },
  'pkg-studio': {
    title: 'Studio pack',
    featureIds: ['feat-voice-core', 'feat-voice-hd', 'feat-ai-eddie', 'feat-translate', 'feat-moderation', 'feat-branding'],
    priceLkr: 16800,
  },
};

function buildLicenseKey() {
  const parts = [];
  for (let i = 0; i < 4; i += 1) {
    parts.push(crypto.randomBytes(2).toString('hex').toUpperCase());
  }
  return `CIRCLE-${parts.join('-')}`;
}

/**
 * One-time license: records purchase and returns plaintext key once (hash stored).
 * Payment is your own flow — this endpoint finalizes entitlement issuance.
 */
async function purchaseFeatureLicense({ userId, featureIds, packageId }) {
  const uid = userId ? String(userId).trim() : '';
  if (!uid) {
    const err = new Error('UNAUTHORIZED');
    err.code = 'UNAUTHORIZED';
    throw err;
  }

  let resolvedIds = [];
  let amountLkr = 0;
  let pkgId = null;

  if (packageId) {
    const pid = String(packageId || '').trim();
    const pkg = PACKAGE_CATALOG[pid];
    if (!pkg) {
      const err = new Error('NOT_FOUND');
      err.code = 'NOT_FOUND';
      throw err;
    }
    resolvedIds = [...pkg.featureIds];
    amountLkr = Number(pkg.priceLkr || 0);
    pkgId = pid;
  } else {
    const raw = Array.isArray(featureIds) ? featureIds : [];
    const set = new Set();
    for (const x of raw) {
      const id = String(x || '').trim();
      if (id) set.add(id);
    }
    resolvedIds = [...set];
    if (!resolvedIds.length) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    for (const id of resolvedIds) {
      if (!FEATURE_CATALOG[id]) {
        const err = new Error('NOT_FOUND');
        err.code = 'NOT_FOUND';
        throw err;
      }
    }
    amountLkr = resolvedIds.reduce((sum, id) => sum + Number(FEATURE_CATALOG[id].priceLkr || 0), 0);
  }

  const features = resolvedIds.map((id) => ({
    id,
    title: FEATURE_CATALOG[id]?.title || id,
  }));

  const licenseId = crypto.randomUUID();
  const licenseKey = buildLicenseKey();
  const licenseKeyHash = sha256Hex(licenseKey);

  await q(
    `INSERT INTO feature_licenses (id, buyer_user_id, license_key_hash, features_json, package_id, amount_lkr, currency, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 'LKR', ?)`,
    [
      licenseId,
      uid,
      licenseKeyHash,
      JSON.stringify(features),
      pkgId,
      amountLkr,
      now(),
    ]
  );

  return {
    licenseId,
    licenseKey,
    features,
    amountLkr,
    currency: 'LKR',
    packageId: pkgId,
  };
}

async function listMyLicenses({ userId }) {
  const uid = String(userId || '').trim();
  if (!uid) return [];
  const rows = await many(
    `SELECT id, features_json, package_id, amount_lkr, currency, created_at
     FROM feature_licenses
     WHERE buyer_user_id = ?
     ORDER BY created_at DESC
     LIMIT 100`,
    [uid]
  );
  return rows.map((r) => ({
    licenseId: r.id,
    packageId: r.package_id || null,
    features: (() => {
      try {
        const parsed = JSON.parse(r.features_json || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
    amountLkr: Number(r.amount_lkr || 0),
    currency: r.currency || 'LKR',
    createdAt: Number(r.created_at || 0),
    keyHint: 'CIRCLE-**** (full key was shown once at purchase)',
  }));
}

async function listAllLicensesAdmin({ limit = 100, offset = 0 }) {
  const capped = Math.max(1, Math.min(Number(limit) || 100, 200));
  const skip = Math.max(0, Number(offset) || 0);
  const totalRow = await one(`SELECT COUNT(*)::bigint AS c FROM feature_licenses`, []);
  const rows = await many(
    `SELECT id, buyer_user_id, features_json, package_id, amount_lkr, currency, created_at
     FROM feature_licenses
     ORDER BY created_at DESC
     OFFSET ?
     LIMIT ?`,
    [skip, capped]
  );
  const items = rows.map((r) => ({
    licenseId: r.id,
    buyerUserId: r.buyer_user_id || null,
    packageId: r.package_id || null,
    features: (() => {
      try {
        const parsed = JSON.parse(r.features_json || '[]');
        return Array.isArray(parsed) ? parsed : [];
      } catch {
        return [];
      }
    })(),
    amountLkr: Number(r.amount_lkr || 0),
    currency: r.currency || 'LKR',
    createdAt: Number(r.created_at || 0),
  }));
  const total = Number(totalRow?.c || 0);
  return { items, total, limit: capped, offset: skip, hasMore: skip + items.length < total };
}

module.exports = {
  FEATURE_CATALOG,
  PACKAGE_CATALOG,
  purchaseFeatureLicense,
  listMyLicenses,
  listAllLicensesAdmin,
};
