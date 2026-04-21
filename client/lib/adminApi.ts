import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';

export type AdminMe = {
  userId: string;
  displayName: string;
  email: string | null;
  roles: string[];
  allowlistAccess: boolean;
  isSuperAdmin: boolean;
};

export type ModerationReportItem = {
  id: string;
  reporter_user_id: string;
  target_type: string;
  target_id: string;
  reason: string;
  reason_code: string | null;
  details: string | null;
  status: string;
  created_at: number;
};

export async function fetchAdminMe(sessionUserId: string): Promise<AdminMe | null> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/admin/me`, { headers: sessionHeaders(sessionUserId) });
  const data = await readJsonObjectSafe(res, 'admin_me');
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) return null;
  const admin = data.admin as AdminMe | undefined;
  return admin ?? null;
}

export async function fetchAdminModerationReports(
  sessionUserId: string,
  opts?: { status?: string; limit?: number }
): Promise<ModerationReportItem[]> {
  const api = circleApiBaseUrl();
  const q = new URLSearchParams();
  if (opts?.status !== undefined) q.set('status', opts.status);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const qs = q.toString();
  const res = await fetch(`${api}/api/admin/moderation/reports${qs ? `?${qs}` : ''}`, {
    headers: sessionHeaders(sessionUserId),
  });
  const data = await readJsonObjectSafe(res, 'admin_reports');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `reports HTTP ${res.status}`)
    );
  }
  return Array.isArray(data.items) ? (data.items as ModerationReportItem[]) : [];
}

export async function postAdminModerationReportAction(
  sessionUserId: string,
  reportId: string,
  status: 'resolved' | 'rejected'
): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/admin/moderation/reports/${encodeURIComponent(reportId)}/action`, {
    method: 'POST',
    headers: sessionHeaders(sessionUserId),
    body: JSON.stringify({ status }),
  });
  const data = await readJsonObjectSafe(res, 'admin_report_action');
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `action HTTP ${res.status}`)
    );
  }
}
