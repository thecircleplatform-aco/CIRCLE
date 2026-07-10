const crypto = require('crypto');
const { one, many, q } = require('./db');

const DEFAULT_FOUNDER = 'ACO Network';
const DEFAULT_COFOUNDER = 'Circle Platform';
const DEFAULT_ISSUED_BY = 'ACO Network · Circle Platform';
const SNAPSHOT_STALE_MS = 24 * 60 * 60 * 1000;

const AGE_VALUES = new Set(['none', '13+', '16+', '18+']);
const SECURITY_VALUES = new Set(['standard', 'elevated', 'verified']);
const CERT_STATUS = new Set(['pending', 'approved', 'revoked']);

function now() {
  return Date.now();
}

function newId() {
  return crypto.randomUUID();
}

function slugToken(slug) {
  return String(slug || 'circle')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 24) || 'circle';
}

function normalizeAge(raw) {
  const v = String(raw || 'none').trim();
  return AGE_VALUES.has(v) ? v : 'none';
}

function normalizeSecurity(raw) {
  const v = String(raw || 'standard').trim();
  return SECURITY_VALUES.has(v) ? v : 'standard';
}

function buildSignaturePayload(row) {
  return JSON.stringify({
    circleId: row.circle_id,
    licenseNumber: row.license_number,
    status: row.status,
    issuedBy: row.issued_by,
    platformLiabilityPct: row.platform_liability_pct,
    adminLiabilityPct: row.admin_liability_pct,
    approvedAt: row.approved_at,
    signedByFounder: row.signed_by_founder,
    signedByCofounder: row.signed_by_cofounder,
  });
}

function hashSignature(payload) {
  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

async function getCircleRow(circleIdRaw) {
  const key = String(circleIdRaw || '').trim();
  if (!key) return null;
  return one('SELECT * FROM circles WHERE id = ? OR slug = ? LIMIT 1', [key, key]);
}

async function getRegistryRow(circleId) {
  return one('SELECT * FROM circle_registry WHERE circle_id = ? LIMIT 1', [circleId]);
}

async function getLatestCertificate(circleId) {
  return one(
    `SELECT * FROM circle_certificates
     WHERE circle_id = ?
     ORDER BY updated_at DESC
     LIMIT 1`,
    [circleId]
  );
}

async function getLiveMemberCount(chatId) {
  const countRow = await one(`SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?`, [chatId]);
  return Number(countRow?.c ?? 0);
}

async function ensureRegistryForCircle(circleIdRaw, seed = {}) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const circleId = String(circle.id);
  const existing = await getRegistryRow(circleId);
  const t = now();
  if (existing) {
    if (seed.ownerUserId && !existing.owner_user_id) {
      await q('UPDATE circle_registry SET owner_user_id = ?, updated_at = ? WHERE circle_id = ?', [
        String(seed.ownerUserId),
        t,
        circleId,
      ]);
    }
    if (seed.ageRestriction) {
      await q('UPDATE circle_registry SET age_restriction = ?, updated_at = ? WHERE circle_id = ?', [
        normalizeAge(seed.ageRestriction),
        t,
        circleId,
      ]);
    }
    return getRegistryRow(circleId);
  }
  const ownerUserId = seed.ownerUserId ? String(seed.ownerUserId) : null;
  const ageRestriction = normalizeAge(seed.ageRestriction || 'none');
  const foundedAt = Number(circle.created_at || t);
  await q(
    `INSERT INTO circle_registry (
      circle_id, owner_user_id, age_restriction, security_level, security_level_override,
      founded_at, updated_at
    ) VALUES (?, ?, ?, 'standard', NULL, ?, ?)`,
    [circleId, ownerUserId, ageRestriction, foundedAt, t]
  );
  return getRegistryRow(circleId);
}

async function computeSecurityLevel(circleId, registryRow) {
  if (registryRow?.security_level_override) {
    return normalizeSecurity(registryRow.security_level_override);
  }
  const cert = await getLatestCertificate(circleId);
  if (cert?.status === 'approved') return 'verified';
  const pc = await one(
    `SELECT trust_score, spam_score FROM private_circles WHERE upgraded_circle_id = ? LIMIT 1`,
    [circleId]
  );
  const trust = pc ? Number(pc.trust_score || 50) : 50;
  const spam = pc ? Number(pc.spam_score || 0) : 0;
  if (trust >= 72 && spam < 15) return 'elevated';
  return 'standard';
}

async function captureMetricSnapshot(circleIdRaw, { force = false } = {}) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) return null;
  const circleId = String(circle.id);
  const memberCount = await getLiveMemberCount(circle.chat_id);
  const latest = await one(
    `SELECT captured_at FROM circle_metric_snapshots
     WHERE circle_id = ?
     ORDER BY captured_at DESC
     LIMIT 1`,
    [circleId]
  );
  const t = now();
  if (!force && latest && t - Number(latest.captured_at) < SNAPSHOT_STALE_MS) {
    return { skipped: true, memberCount };
  }
  await q(
    `INSERT INTO circle_metric_snapshots (id, circle_id, member_count, captured_at) VALUES (?, ?, ?, ?)`,
    [newId(), circleId, memberCount, t]
  );
  return { skipped: false, memberCount, capturedAt: t };
}

async function computeGrowthMetrics(circleId) {
  const t = now();
  const rows = await many(
    `SELECT member_count, captured_at FROM circle_metric_snapshots
     WHERE circle_id = ?
     ORDER BY captured_at DESC
     LIMIT 90`,
    [circleId]
  );
  const current = rows[0] ? Number(rows[0].member_count) : 0;
  const pickAt = (msAgo) => {
    const target = t - msAgo;
    let best = rows[rows.length - 1];
    for (const r of rows) {
      if (Number(r.captured_at) <= target) {
        best = r;
        break;
      }
    }
    return best ? Number(best.member_count) : current;
  };
  const at7d = pickAt(7 * 24 * 60 * 60 * 1000);
  const at30d = pickAt(30 * 24 * 60 * 60 * 1000);
  const members7d = Math.max(0, current - at7d);
  const members30d = Math.max(0, current - at30d);
  const pct30d = at30d > 0 ? Math.round(((current - at30d) / at30d) * 100) : current > 0 ? 100 : 0;
  let label = 'steady';
  if (pct30d >= 80 || members7d >= 50) label = 'surge';
  else if (pct30d >= 25 || members7d >= 15) label = 'fast';
  else if (pct30d <= 3 && members30d <= 2) label = 'slow';
  return { label, members7d, members30d, pct30d, current };
}

async function listPublicAdmins(circleId) {
  const rows = await many(
    `SELECT cab.user_id, cab.badge_label, cab.created_at, u.display_name, u.avatar_url
     FROM circle_admin_bindings cab
     JOIN users u ON u.id = cab.user_id
     WHERE cab.circle_id = ?
     ORDER BY cab.created_at ASC`,
    [circleId]
  );
  return rows.map((r) => ({
    userId: String(r.user_id),
    displayName: String(r.display_name || 'Member'),
    badgeLabel: String(r.badge_label || 'Circle Admin'),
    since: Number(r.created_at || 0),
    avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
  }));
}

async function resolveOwner(circleId, registryRow) {
  const ownerId = registryRow?.owner_user_id ? String(registryRow.owner_user_id) : null;
  if (!ownerId) return null;
  const u = await one('SELECT id, display_name, avatar_url FROM users WHERE id = ? LIMIT 1', [ownerId]);
  if (!u) return null;
  return {
    userId: String(u.id),
    displayName: String(u.display_name || 'Owner'),
    avatarUrl: u.avatar_url ? String(u.avatar_url) : null,
  };
}

function parseLetterBodyJson(raw) {
  if (!raw) return null;
  try {
    const v = typeof raw === 'string' ? JSON.parse(raw) : raw;
    if (!v || typeof v !== 'object' || Array.isArray(v)) return null;
    const paragraphs = Array.isArray(v.paragraphs)
      ? v.paragraphs.map((p) => String(p).trim()).filter(Boolean).slice(0, 6)
      : [];
    const tags = Array.isArray(v.tags)
      ? v.tags.map((t) => String(t).trim()).filter(Boolean).slice(0, 8)
      : [];
    const headline = String(v.headline || '').trim().slice(0, 120);
    const summary = String(v.summary || '').trim().slice(0, 500);
    if (!headline && !summary && !paragraphs.length) return null;
    return {
      headline: headline || 'Certificate of Authorization',
      summary,
      paragraphs,
      tags,
      aiGenerated: Boolean(v.aiGenerated),
    };
  } catch {
    return null;
  }
}

function mapCertificateRow(row) {
  if (!row) return null;
  const letterBody = parseLetterBodyJson(row.letter_body_json);
  const letterPreview =
    letterBody?.summary ||
    (letterBody?.paragraphs?.length ? letterBody.paragraphs[0] : '') ||
    `ACO Network · Circle Platform certifies ${row.issuer_platform || 'Circle'} public circle ${row.license_number || 'pending'}.`;
  return {
    id: String(row.id),
    status: String(row.status),
    licenseNumber: row.license_number ? String(row.license_number) : null,
    issuedBy: String(row.issued_by || DEFAULT_ISSUED_BY),
    issuerMotherNetwork: String(row.issuer_mother_network || 'ACO'),
    issuerPlatform: String(row.issuer_platform || 'Circle'),
    platformLiabilityPct: Number(row.platform_liability_pct ?? 50),
    adminLiabilityPct: Number(row.admin_liability_pct ?? 50),
    approvedAt: row.approved_at != null ? Number(row.approved_at) : null,
    signedByFounder: String(row.signed_by_founder || DEFAULT_FOUNDER),
    signedByCofounder: String(row.signed_by_cofounder || DEFAULT_COFOUNDER),
    signatureHash: row.signature_hash ? String(row.signature_hash) : null,
    letterPreview,
    letterBody,
    reviewNotes: row.review_notes ? String(row.review_notes) : null,
  };
}

async function generateLicenseNumber(circle) {
  const year = new Date().getFullYear();
  const base = `ACO-CIR-${year}-${slugToken(circle.slug)}`;
  for (let i = 0; i < 30; i++) {
    const suffix = i === 0 ? '' : `-${i}`;
    const candidate = `${base}${suffix}`;
    const hit = await one('SELECT 1 AS ok FROM circle_certificates WHERE license_number = ? LIMIT 1', [
      candidate,
    ]);
    if (!hit) return candidate;
  }
  return `${base}-${crypto.randomBytes(3).toString('hex')}`;
}

async function issueCertificate({
  circleId: circleIdRaw,
  status = 'approved',
  actorUserId = null,
  reviewNotes = null,
  platformLiabilityPct = 0,
  adminLiabilityPct = 0,
  issuedBy = DEFAULT_ISSUED_BY,
  issuerMotherNetwork = 'ACO',
  issuerPlatform = 'Circle',
  signedByFounder = DEFAULT_FOUNDER,
  signedByCofounder = DEFAULT_COFOUNDER,
  letterBodyJson = null,
} = {}) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const circleId = String(circle.id);
  const safeStatus = CERT_STATUS.has(status) ? status : 'pending';
  const t = now();
  let row = await getLatestCertificate(circleId);
  const plat = Math.min(100, Math.max(0, Number(platformLiabilityPct) || 0));
  const admin = Math.min(100, Math.max(0, Number(adminLiabilityPct) || 0));

  if (!row) {
    const id = newId();
    const licenseNumber = safeStatus === 'approved' ? await generateLicenseNumber(circle) : null;
    const approvedAt = safeStatus === 'approved' ? t : null;
    await q(
      `INSERT INTO circle_certificates (
        id, circle_id, status, license_number, issued_by, issuer_mother_network, issuer_platform,
        platform_liability_pct, admin_liability_pct, signed_by_founder, signed_by_cofounder,
        signature_hash, approved_at, approved_by_user_id, review_notes, letter_body_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        circleId,
        safeStatus,
        licenseNumber,
        issuedBy,
        issuerMotherNetwork,
        issuerPlatform,
        plat,
        admin,
        signedByFounder,
        signedByCofounder,
        approvedAt,
        safeStatus === 'approved' ? actorUserId : null,
        reviewNotes ? String(reviewNotes).slice(0, 2000) : null,
        letterBodyJson ? JSON.stringify(letterBodyJson) : null,
        t,
        t,
      ]
    );
    row = await one('SELECT * FROM circle_certificates WHERE id = ? LIMIT 1', [id]);
  } else {
    const licenseNumber =
      row.license_number || (safeStatus === 'approved' ? await generateLicenseNumber(circle) : null);
    const approvedAt = safeStatus === 'approved' ? Number(row.approved_at || t) : row.approved_at;
    await q(
      `UPDATE circle_certificates SET
        status = ?, license_number = ?, issued_by = ?, issuer_mother_network = ?, issuer_platform = ?,
        platform_liability_pct = ?, admin_liability_pct = ?, signed_by_founder = ?, signed_by_cofounder = ?,
        approved_at = ?, approved_by_user_id = ?, review_notes = ?,
        letter_body_json = COALESCE(?, letter_body_json), updated_at = ?
       WHERE id = ?`,
      [
        safeStatus,
        licenseNumber,
        issuedBy,
        issuerMotherNetwork,
        issuerPlatform,
        plat,
        admin,
        signedByFounder,
        signedByCofounder,
        safeStatus === 'approved' ? approvedAt || t : approvedAt,
        safeStatus === 'approved' ? actorUserId : row.approved_by_user_id,
        reviewNotes != null ? String(reviewNotes).slice(0, 2000) : row.review_notes,
        letterBodyJson ? JSON.stringify(letterBodyJson) : null,
        t,
        row.id,
      ]
    );
    row = await one('SELECT * FROM circle_certificates WHERE id = ? LIMIT 1', [row.id]);
  }

  if (row && safeStatus === 'approved') {
    const sig = hashSignature(buildSignaturePayload(row));
    await q('UPDATE circle_certificates SET signature_hash = ? WHERE id = ?', [sig, row.id]);
    row = await one('SELECT * FROM circle_certificates WHERE id = ? LIMIT 1', [row.id]);
    await q('UPDATE circle_registry SET security_level = ?, updated_at = ? WHERE circle_id = ?', [
      'verified',
      t,
      circleId,
    ]);
  }

  return mapCertificateRow(row);
}

async function getCircleDossierExtras(circleIdRaw) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const circleId = String(circle.id);
  await ensureRegistryForCircle(circleId);
  await captureMetricSnapshot(circleId);
  const registry = await getRegistryRow(circleId);
  const securityLevel = await computeSecurityLevel(circleId, registry);
  if (!registry.security_level_override && registry.security_level !== securityLevel) {
    await q('UPDATE circle_registry SET security_level = ?, updated_at = ? WHERE circle_id = ?', [
      securityLevel,
      now(),
      circleId,
    ]);
    registry.security_level = securityLevel;
  }
  const growth = await computeGrowthMetrics(circleId);
  const certRow = await getLatestCertificate(circleId);
  return {
    owner: await resolveOwner(circleId, registry),
    admins: await listPublicAdmins(circleId),
    foundedAt: Number(registry.founded_at || circle.created_at || 0),
    ageRestriction: String(registry.age_restriction || 'none'),
    securityLevel: registry.security_level_override
      ? String(registry.security_level_override)
      : String(registry.security_level || securityLevel),
    growth,
    certificate: mapCertificateRow(certRow),
    registryUpdatedAt: Number(registry.updated_at || 0),
  };
}

async function getRegistryBundleAdmin(circleIdRaw) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const circleId = String(circle.id);
  await ensureRegistryForCircle(circleId);
  await captureMetricSnapshot(circleId, { force: true });
  const registry = await getRegistryRow(circleId);
  const securityLevel = await computeSecurityLevel(circleId, registry);
  const growth = await computeGrowthMetrics(circleId);
  const certRow = await getLatestCertificate(circleId);
  return {
    circle: {
      id: circleId,
      slug: circle.slug,
      title: circle.title,
      iconUrl: circle.icon_url,
      bannerUrl: circle.banner_url,
      rulesText: circle.rules_text,
      memberCount: Number(circle.member_count || 0),
      createdAt: Number(circle.created_at || 0),
    },
    registry: {
      circleId,
      ownerUserId: registry.owner_user_id ? String(registry.owner_user_id) : null,
      ageRestriction: String(registry.age_restriction || 'none'),
      securityLevel: String(registry.security_level || 'standard'),
      securityLevelOverride: registry.security_level_override
        ? String(registry.security_level_override)
        : null,
      foundedAt: Number(registry.founded_at || 0),
      updatedAt: Number(registry.updated_at || 0),
      securityComputed: securityLevel,
    },
    certificate: certRow,
    growth,
  };
}

async function updateRegistryAdmin(circleIdRaw, patch = {}) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const circleId = String(circle.id);
  await ensureRegistryForCircle(circleId);
  const t = now();
  const sets = ['updated_at = ?'];
  const params = [t];
  if (patch.ownerUserId !== undefined) {
    sets.push('owner_user_id = ?');
    params.push(patch.ownerUserId ? String(patch.ownerUserId) : null);
  }
  if (patch.ageRestriction !== undefined) {
    sets.push('age_restriction = ?');
    params.push(normalizeAge(patch.ageRestriction));
  }
  if (patch.securityLevelOverride !== undefined) {
    const v = patch.securityLevelOverride;
    sets.push('security_level_override = ?');
    params.push(v == null || v === '' ? null : normalizeSecurity(v));
  }
  params.push(circleId);
  await q(`UPDATE circle_registry SET ${sets.join(', ')} WHERE circle_id = ?`, params);
  return getRegistryBundleAdmin(circleId);
}

async function updateCertificateAdmin(circleIdRaw, patch = {}) {
  const circle = await getCircleRow(circleIdRaw);
  if (!circle) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const status = patch.status ? String(patch.status) : undefined;
  if (status === 'approved') {
    return issueCertificate({
      circleId: circle.id,
      status: 'approved',
      actorUserId: patch.actorUserId,
      reviewNotes: patch.reviewNotes,
      platformLiabilityPct: patch.platformLiabilityPct,
      adminLiabilityPct: patch.adminLiabilityPct,
      issuedBy: patch.issuedBy,
      issuerMotherNetwork: patch.issuerMotherNetwork,
      issuerPlatform: patch.issuerPlatform,
    });
  }
  const row = await getLatestCertificate(circle.id);
  if (!row) {
    return issueCertificate({
      circleId: circle.id,
      status: status || 'pending',
      actorUserId: patch.actorUserId,
      reviewNotes: patch.reviewNotes,
    });
  }
  const t = now();
  if (status === 'revoked') {
    await q('UPDATE circle_certificates SET status = ?, updated_at = ?, review_notes = COALESCE(?, review_notes) WHERE id = ?', [
      'revoked',
      t,
      patch.reviewNotes != null ? String(patch.reviewNotes).slice(0, 2000) : null,
      row.id,
    ]);
  }
  if (patch.platformLiabilityPct != null || patch.adminLiabilityPct != null) {
    await q(
      'UPDATE circle_certificates SET platform_liability_pct = ?, admin_liability_pct = ?, updated_at = ? WHERE id = ?',
      [
        patch.platformLiabilityPct != null ? Number(patch.platformLiabilityPct) : row.platform_liability_pct,
        patch.adminLiabilityPct != null ? Number(patch.adminLiabilityPct) : row.admin_liability_pct,
        t,
        row.id,
      ]
    );
  }
  return mapCertificateRow(await one('SELECT * FROM circle_certificates WHERE id = ? LIMIT 1', [row.id]));
}

/** Issue approved certificates for official company circles (ACO, Circle Live, …). */
async function seedCompanyCircleCertificates() {
  const { COMPANY_CIRCLE_SEEDS } = require('./data/companyCircles');
  const issued = [];
  for (const spec of COMPANY_CIRCLE_SEEDS) {
    const circle = await getCircleRow(spec.slug);
    if (!circle) continue;
    const circleId = String(circle.id);
    await ensureRegistryForCircle(circleId, { ageRestriction: 'none' });
    const existing = await getLatestCertificate(circleId);
    if (existing?.status === 'approved') {
      issued.push({ slug: circle.slug, circleId, skipped: true });
      continue;
    }
    await issueCertificate({
      circleId,
      status: 'approved',
      actorUserId: null,
      reviewNotes: spec.reviewNotes,
      issuedBy: DEFAULT_ISSUED_BY,
      platformLiabilityPct: 50,
      adminLiabilityPct: 50,
    });
    issued.push({ slug: circle.slug, circleId, skipped: false });
  }
  return issued;
}

async function bindOwnerAsAdmin(circleId, ownerUserId, grantedByUserId) {
  if (!ownerUserId) return;
  const t = now();
  await q(
    `INSERT INTO circle_admin_bindings (circle_id, user_id, badge_label, granted_by_user_id, created_at)
     VALUES (?, ?, 'Owner', ?, ?)
     ON CONFLICT (circle_id, user_id) DO UPDATE SET
       badge_label = CASE WHEN circle_admin_bindings.badge_label = 'Circle Admin' THEN 'Owner' ELSE circle_admin_bindings.badge_label END,
       created_at = circle_admin_bindings.created_at`,
    [circleId, String(ownerUserId), grantedByUserId ? String(grantedByUserId) : null, t]
  );
}

module.exports = {
  ensureRegistryForCircle,
  captureMetricSnapshot,
  computeGrowthMetrics,
  computeSecurityLevel,
  issueCertificate,
  getCircleDossierExtras,
  getRegistryBundleAdmin,
  updateRegistryAdmin,
  updateCertificateAdmin,
  bindOwnerAsAdmin,
  seedCompanyCircleCertificates,
  mapCertificateRow,
  DEFAULT_FOUNDER,
  DEFAULT_COFOUNDER,
};
