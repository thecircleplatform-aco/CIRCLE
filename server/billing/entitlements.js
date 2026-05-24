/**
 * Server-side entitlement validation (skeleton).
 *
 * Today, paid feature access is implied by `feature_licenses` rows via licenseService.
 * RevenueCat and PayHere are client/config-only at v2.1.0 — do not trust SDK alone for guards.
 *
 * Wire into route handlers incrementally; do not change existing /api/licenses/* behavior.
 */

const { many } = require('../db');

/**
 * @typedef {Object} EntitlementRow
 * @property {string} userId
 * @property {string[]} featureIds
 * @property {'revenuecat'|'license_key'|'payhere'|'admin_grant'} source
 * @property {string} [expiresAt]
 * @property {string} [revokedAt]
 */

/**
 * @param {string} userId
 * @returns {Promise<string[]>} distinct feature ids from license purchases
 */
async function featureIdsFromLicenses(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return [];

  const rows = await many(
    `SELECT features_json
     FROM feature_licenses
     WHERE buyer_user_id = ?
     ORDER BY created_at DESC
     LIMIT 200`,
    [uid]
  );

  const ids = new Set();
  for (const row of rows) {
    try {
      const parsed = JSON.parse(row.features_json || '[]');
      if (!Array.isArray(parsed)) continue;
      for (const f of parsed) {
        const id = String(f?.id || f || '').trim();
        if (id) ids.add(id);
      }
    } catch {
      /* skip malformed row */
    }
  }
  return [...ids];
}

/**
 * @param {string} userId
 * @param {string} featureId
 * @returns {Promise<boolean>}
 */
async function userHasFeature(userId, featureId) {
  const fid = String(featureId || '').trim();
  if (!fid) return false;

  const licensed = await featureIdsFromLicenses(userId);
  if (licensed.includes(fid)) return true;

  // TODO: RevenueCat server webhook / subscriber API — entitlements.circle_pro
  // TODO: PayHere paid orders linked to user_id (commerce tables)
  // TODO: admin_grant rows with audit trail

  return false;
}

/**
 * @param {string} userId
 * @returns {Promise<EntitlementRow[]>}
 */
async function listEntitlementsForUser(userId) {
  const uid = String(userId || '').trim();
  if (!uid) return [];

  const featureIds = await featureIdsFromLicenses(uid);
  if (!featureIds.length) return [];

  return [
    {
      userId: uid,
      featureIds,
      source: 'license_key',
    },
  ];
}

module.exports = {
  userHasFeature,
  listEntitlementsForUser,
  featureIdsFromLicenses,
};
