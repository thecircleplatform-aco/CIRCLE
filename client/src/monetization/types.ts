/**
 * Canonical monetization types (align with docs/MONETIZATION.md and server/billing/).
 */

/** How the user obtained access — server is source of truth for gated APIs. */
export type EntitlementSource = 'revenuecat' | 'license_key' | 'payhere' | 'admin_grant';

/** Server-normalized grant (future `/api/billing/entitlements`; today derived from licenses + RC client). */
export type Entitlement = {
  userId: string;
  featureIds: string[];
  source: EntitlementSource;
  expiresAt?: string;
  revokedAt?: string;
};

/** RevenueCat Circle Pro SKUs (see `lib/revenueCatConfig.ts`) or feature/package ids from license catalog. */
export type CircleProProductId = 'yearly' | 'monthly' | 'weekly';

/** One-time feature or package id from `server/licenseService.js` catalogs. */
export type FeatureProductId =
  | 'feat-voice-core'
  | 'feat-voice-hd'
  | 'feat-ai-eddie'
  | 'feat-translate'
  | 'feat-moderation'
  | 'feat-branding'
  | 'pkg-starter'
  | 'pkg-pro'
  | 'pkg-studio';

export type ProductId = CircleProProductId | FeatureProductId | (string & {});

/** Subscription lifecycle — RC CustomerInfo maps into this on the client; licenses are perpetual unless revoked. */
export type SubscriptionStatus =
  | 'unknown'
  | 'none'
  | 'active'
  | 'expired'
  | 'grace_period'
  | 'cancelled';

/** Row shape from `GET /api/licenses/mine`. */
export type FeatureLicenseRecord = {
  licenseId: string;
  packageId: string | null;
  features: Array<{ id: string; title?: string }>;
  amountLkr: number;
  currency: string;
  createdAt: number;
  keyHint: string;
};

/** Response from `POST /api/licenses/purchase` (plaintext key shown once). */
export type FeatureLicensePurchaseResult = {
  licenseId: string;
  licenseKey: string;
  features: Array<{ id: string; title?: string }>;
  amountLkr: number;
  currency: string;
  packageId: string | null;
};
