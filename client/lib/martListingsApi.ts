import { circleApiBaseUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';
import { readJsonObjectSafe } from './httpJson';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import {
  apiListingToMartListing,
  type MartListing,
  type MartListingType,
  type MartSellerAccount,
  type MartSellerQuota,
} from './circleMartCatalog';

export type CreateMartListingInput = {
  title: string;
  description?: string;
  mediaUrl?: string;
  images?: string[];
  price?: number;
  compareAt?: number;
  type: MartListingType;
  circleId?: string;
  circleTitle?: string;
  tags?: string[];
  externalLink?: string;
  deliveryNote?: string;
};

export async function fetchMartListingsApi(
  userId: string,
  opts?: { type?: MartListingType; limit?: number; featured?: boolean }
): Promise<MartListing[]> {
  const api = circleApiBaseUrl();
  const params = new URLSearchParams();
  if (opts?.type) params.set('type', opts.type);
  if (opts?.limit) params.set('limit', String(opts.limit));
  if (opts?.featured) params.set('featured', '1');
  const qs = params.toString();
  const res = await fetch(`${api}/api/mart/listings${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'mart_listings');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `mart_listings HTTP ${res.status}`)
    );
  }
  const items = Array.isArray(data.listings) ? data.listings : [];
  return items.map((row) => apiListingToMartListing(row as Record<string, unknown>));
}

export async function fetchMartListingByIdApi(userId: string, listingId: string): Promise<MartListing> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/listings/${encodeURIComponent(listingId)}`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'mart_listing');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `mart_listing HTTP ${res.status}`)
    );
  }
  const listing = data.listing as Record<string, unknown> | undefined;
  if (!listing) throw new Error('not_found');
  return apiListingToMartListing(listing);
}

export async function createMartListingApi(
  userId: string,
  input: CreateMartListingInput
): Promise<MartListing> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/listings`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify(input),
  });
  const data = await readJsonObjectSafe(res, 'mart_listing_create');
  if (!res.ok) {
    if (data.error === 'listing_limit') {
      const err = new Error('listing_limit');
      (err as Error & { quota?: MartSellerQuota }).quota = data.quota as MartSellerQuota;
      throw err;
    }
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `mart_listing_create HTTP ${res.status}`)
    );
  }
  const listing = data.listing as Record<string, unknown> | undefined;
  if (!listing) throw new Error('invalid_listing_response');
  return apiListingToMartListing(listing);
}

export async function fetchMyMartListingsApi(userId: string): Promise<MartListing[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/listings/mine`, {
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'mart_listings_mine');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `mart_listings_mine HTTP ${res.status}`)
    );
  }
  const items = Array.isArray(data.listings) ? data.listings : [];
  return items.map((row) => apiListingToMartListing(row as Record<string, unknown>));
}

export async function fetchMartSellerQuotaApi(userId: string): Promise<MartSellerQuota> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/seller/quota`, { headers: sessionHeaders(userId) });
  const data = await readJsonObjectSafe(res, 'mart_seller_quota');
  if (!res.ok) throw new Error('quota_failed');
  return data.quota as MartSellerQuota;
}

export async function fetchMartSellerAccountApi(userId: string): Promise<MartSellerAccount> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/seller/account`, { headers: sessionHeaders(userId) });
  const data = await readJsonObjectSafe(res, 'mart_seller_account');
  if (!res.ok) throw new Error('account_failed');
  return data.account as MartSellerAccount;
}

export async function startMartSellerConnectApi(userId: string): Promise<{ onboardingUrl: string; message: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/seller/connect`, {
    method: 'POST',
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'mart_seller_connect');
  if (!res.ok) throw new Error('connect_failed');
  return {
    onboardingUrl: String(data.onboardingUrl ?? ''),
    message: String(data.message ?? ''),
  };
}

export async function completeMartSellerConnectDemoApi(userId: string): Promise<MartSellerAccount> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/mart/seller/connect/complete-demo`, {
    method: 'POST',
    headers: sessionHeaders(userId),
  });
  const data = await readJsonObjectSafe(res, 'mart_seller_connect_demo');
  if (!res.ok) throw new Error('connect_demo_failed');
  return data.account as MartSellerAccount;
}
