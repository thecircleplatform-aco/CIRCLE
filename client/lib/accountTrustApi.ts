import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';
import { sessionHeaders } from './circleSession';

export type AccountTrustSnapshot = {
  blockedByCount: number;
  iBlockedCount: number;
  pendingModerationReports: number;
  ghostLanguageRemovals: number;
  postingMuted: boolean;
  healthPercent: number;
  attentionPercent: number;
  shadowRelativeRisk: number;
  lastSecurityScanAt: number | null;
  securityScanSummary: string | null;
  generatedAt: number;
};

function parseTrust(data: Record<string, unknown>): AccountTrustSnapshot {
  return {
    blockedByCount: Number(data.blockedByCount ?? 0),
    iBlockedCount: Number(data.iBlockedCount ?? 0),
    pendingModerationReports: Number(data.pendingModerationReports ?? 0),
    ghostLanguageRemovals: Number(data.ghostLanguageRemovals ?? 0),
    postingMuted: Boolean(data.postingMuted),
    healthPercent: Number(data.healthPercent ?? 70),
    attentionPercent: Number(data.attentionPercent ?? 30),
    shadowRelativeRisk: Number(data.shadowRelativeRisk ?? 0),
    lastSecurityScanAt:
      data.lastSecurityScanAt != null && Number(data.lastSecurityScanAt) > 0
        ? Number(data.lastSecurityScanAt)
        : null,
    securityScanSummary:
      typeof data.securityScanSummary === 'string' && data.securityScanSummary.trim()
        ? data.securityScanSummary.trim()
        : null,
    generatedAt: Number(data.generatedAt ?? Date.now()),
  };
}

export async function fetchAccountTrust(sessionUserId: string): Promise<AccountTrustSnapshot> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/me/account-trust`, {
    headers: sessionHeaders(sessionUserId),
  });
  const data = await readJsonObjectSafe(res, 'account_trust');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `account_trust HTTP ${res.status}`)
    );
  }
  return parseTrust(data as Record<string, unknown>);
}

export async function refreshAccountTrust(sessionUserId: string): Promise<AccountTrustSnapshot> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/me/account-trust/refresh`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: '{}',
  });
  const data = await readJsonObjectSafe(res, 'account_trust_refresh');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(
        typeof data.error === 'string' ? data.error : undefined,
        `account_trust_refresh HTTP ${res.status}`
      )
    );
  }
  return parseTrust(data as Record<string, unknown>);
}
