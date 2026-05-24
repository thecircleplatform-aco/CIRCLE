import { sessionHeaders } from '../../../lib/circleSession';
import { apiErrorOrHttpFallback } from '../../../lib/apiUserFacingError';
import { readJsonObjectSafe } from '../../../lib/httpJson';
import { circleApiBaseUrl } from '../../../lib/circleApiEnv';

import type { Entitlement, FeatureLicensePurchaseResult, FeatureLicenseRecord } from '../types';

async function authedJson<T>(
  userId: string,
  path: string,
  init: RequestInit = {}
): Promise<T> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...sessionHeaders(userId),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
  const data = await readJsonObjectSafe(res, path);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `HTTP ${res.status}`)
    );
  }
  return data as T;
}

/** List feature licenses purchased by the signed-in user. */
export async function fetchMyFeatureLicenses(userId: string): Promise<FeatureLicenseRecord[]> {
  const data = await authedJson<{ ok: boolean; items?: FeatureLicenseRecord[] }>(
    userId,
    '/api/licenses/mine'
  );
  return Array.isArray(data.items) ? data.items : [];
}

/** Finalize a feature/package purchase (payment flow is separate; server issues key). */
export async function purchaseFeatureLicense(
  userId: string,
  body: { featureIds?: string[]; packageId?: string }
): Promise<FeatureLicensePurchaseResult> {
  const data = await authedJson<FeatureLicensePurchaseResult & { ok: boolean }>(
    userId,
    '/api/licenses/purchase',
    { method: 'POST', body: JSON.stringify(body) }
  );
  return {
    licenseId: String(data.licenseId ?? ''),
    licenseKey: String(data.licenseKey ?? ''),
    features: Array.isArray(data.features) ? data.features : [],
    amountLkr: Number(data.amountLkr ?? 0),
    currency: String(data.currency ?? 'LKR'),
    packageId: data.packageId != null ? String(data.packageId) : null,
  };
}

/**
 * Derive entitlements from license rows until `GET /api/billing/entitlements` exists.
 */
export function entitlementsFromLicenses(userId: string, licenses: FeatureLicenseRecord[]): Entitlement[] {
  return licenses.map((row) => ({
    userId,
    featureIds: row.features.map((f) => String(f.id || '').trim()).filter(Boolean),
    source: 'license_key' as const,
  }));
}

/**
 * Unified server entitlement list (RevenueCat sync, PayHere, admin grants).
 * TODO: implement `GET /api/billing/entitlements` in server/billing and wire here.
 */
export async function fetchServerEntitlements(_userId: string): Promise<Entitlement[]> {
  // TODO: return authedJson(..., '/api/billing/entitlements') when route ships.
  return [];
}

/**
 * Circle Pro subscription state — keep using `hooks/useRevenueCat` until this module owns a hook.
 * TODO: `useEntitlements` composes RC CustomerInfo + fetchServerEntitlements + licenses.
 */
export function revenueCatIntegrationNote(): string {
  return 'Use hooks/useRevenueCat and lib/revenueCat.ts; do not duplicate Purchases SDK calls here yet.';
}
