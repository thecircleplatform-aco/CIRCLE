import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { readJsonObjectSafe } from './httpJson';

export type StudioSubmission = {
  id: string;
  user_id?: string;
  title: string;
  summary?: string | null;
  status: 'draft' | 'pending' | 'approved' | 'rejected' | string;
  created_at: number;
  updated_at: number;
  reviewed_at?: number | null;
  review_note?: string | null;
  contributor_name?: string | null;
  contributor_email?: string | null;
  changeset?: StudioChangeset | null;
};

export type StudioChangeset = {
  version: string;
  devkitVersion?: string;
  files: Array<{ path: string; content: string }>;
};

export type StudioDevkitBundle = {
  version: string;
  files: Array<{ path: string; content: string }>;
  policy: Record<string, unknown>;
};

async function studioFetch(sessionUserId: string, path: string, init?: RequestInit) {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}${path}`, {
    ...init,
    headers: {
      ...sessionHeaders(sessionUserId),
      ...(init?.headers || {}),
    },
  });
  const data = await readJsonObjectSafe(res);
  if (!res.ok) {
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `studio HTTP ${res.status}`)
    );
  }
  return data;
}

export type StudioContributorProfile = {
  userId: string;
  displayName: string;
  email?: string | null;
  circleId?: string | null;
  avatarUrl?: string | null;
  bio?: string | null;
  country?: string | null;
  isVerified?: boolean;
  accountStatus?: string;
  memberSince?: number;
  contributor?: { trustTier?: string; joinedAt?: number };
  stats?: {
    submissions?: number;
    componentSubmissions?: number;
    proposals?: number;
    approvedSubmissions?: number;
  };
};

export async function fetchStudioContributorProfile(sessionUserId: string): Promise<StudioContributorProfile> {
  const data = await studioFetch(sessionUserId, '/api/studio/profile/me');
  return data.profile as StudioContributorProfile;
}

export async function fetchStudioHealth() {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/studio/health`);
  return readJsonObjectSafe(res);
}

export async function fetchStudioDevkitLatest() {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/studio/devkit/latest`);
  const data = await readJsonObjectSafe(res);
  if (!res.ok) throw new Error('devkit_unavailable');
  return data.devkit as Record<string, unknown>;
}

export async function fetchStudioDevkitBundle() {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/studio/devkit/bundle`);
  const data = await readJsonObjectSafe(res);
  if (!res.ok) throw new Error('devkit_bundle_unavailable');
  return data.bundle as StudioDevkitBundle;
}

export async function fetchMyStudioSubmissions(sessionUserId: string): Promise<StudioSubmission[]> {
  const data = await studioFetch(sessionUserId, '/api/studio/submissions/mine');
  return Array.isArray(data.items) ? data.items : [];
}

export async function createStudioSubmission(
  sessionUserId: string,
  body: { title: string; summary?: string; changeset?: StudioChangeset }
): Promise<StudioSubmission> {
  const data = await studioFetch(sessionUserId, '/api/studio/submissions', {
    method: 'POST',
    body: JSON.stringify(body),
  });
  return data.submission as StudioSubmission;
}

export async function submitStudioSubmission(sessionUserId: string, submissionId: string): Promise<StudioSubmission> {
  const data = await studioFetch(sessionUserId, `/api/studio/submissions/${submissionId}/submit`, {
    method: 'POST',
    body: '{}',
  });
  return data.submission as StudioSubmission;
}

export async function fetchStudioAdminMe(sessionUserId: string): Promise<{ isSuperAdmin: boolean }> {
  const data = await studioFetch(sessionUserId, '/api/studio/admin/me');
  return { isSuperAdmin: Boolean(data.isSuperAdmin) };
}

export async function fetchStudioSubmissionsAdmin(
  sessionUserId: string,
  opts?: { status?: string }
): Promise<StudioSubmission[]> {
  const q = opts?.status ? `?status=${encodeURIComponent(opts.status)}` : '';
  const data = await studioFetch(sessionUserId, `/api/studio/admin/submissions${q}`);
  return Array.isArray(data.items) ? data.items : [];
}

export async function approveStudioSubmissionAdmin(
  sessionUserId: string,
  submissionId: string,
  reviewNote?: string
) {
  return studioFetch(sessionUserId, `/api/studio/admin/submissions/${submissionId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote: reviewNote || '' }),
  });
}

export async function rejectStudioSubmissionAdmin(
  sessionUserId: string,
  submissionId: string,
  reviewNote?: string
) {
  return studioFetch(sessionUserId, `/api/studio/admin/submissions/${submissionId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote: reviewNote || '' }),
  });
}

/** @deprecated Use `aiCompanionGeminiStreamRequest` from `aiCompanionApi.ts` */
export async function studioAiChat(
  message: string,
  opts?: { history?: Array<{ role: string; text: string }>; context?: Record<string, unknown> }
) {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/ai-companion/gemini`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Circle-Studio': '1' },
    body: JSON.stringify({ message, history: opts?.history, intent: 'companion' }),
  });
  const data = await readJsonObjectSafe(res);
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'ai_failed');
  return data as { reply: string; mode: string };
}

export async function fetchStudioExtensions() {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/studio/extensions`);
  const data = await readJsonObjectSafe(res);
  if (!res.ok) throw new Error('extensions_unavailable');
  return Array.isArray(data.items) ? data.items : [];
}

export async function reseedStudioSandbox() {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/studio/sandbox/reseed`, { method: 'POST' });
  const data = await readJsonObjectSafe(res);
  if (!res.ok) throw new Error(typeof data.error === 'string' ? data.error : 'reseed_failed');
  return data;
}

export type StudioProposal = {
  id: string;
  workspace_id?: string;
  user_id?: string;
  title: string;
  summary?: string | null;
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | string;
  created_at: number;
  updated_at: number;
  reviewed_at?: number | null;
  review_note?: string | null;
  contributor_name?: string | null;
  contributor_email?: string | null;
  workspace_name?: string | null;
  snapshot?: {
    workspaceSnapshot?: Record<string, unknown>;
    database?: { collections?: Array<Record<string, unknown>> };
    modules?: Array<Record<string, unknown>>;
    screens?: Array<Record<string, unknown>>;
    workflows?: Array<Record<string, unknown>>;
  } | null;
};

export async function fetchMyStudioProposals(sessionUserId: string): Promise<StudioProposal[]> {
  const data = await studioFetch(sessionUserId, '/api/studio/builder/proposals/mine');
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchStudioProposalsAdmin(
  sessionUserId: string,
  opts?: { status?: string }
): Promise<StudioProposal[]> {
  const q = opts?.status ? `?status=${encodeURIComponent(opts.status)}` : '';
  const data = await studioFetch(sessionUserId, `/api/studio/admin/proposals${q}`);
  return Array.isArray(data.items) ? data.items : [];
}

export async function approveStudioProposalAdmin(
  sessionUserId: string,
  proposalId: string,
  reviewNote?: string
) {
  return studioFetch(sessionUserId, `/api/studio/admin/proposals/${proposalId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote: reviewNote || '' }),
  });
}

export async function rejectStudioProposalAdmin(
  sessionUserId: string,
  proposalId: string,
  reviewNote?: string
) {
  return studioFetch(sessionUserId, `/api/studio/admin/proposals/${proposalId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote: reviewNote || '' }),
  });
}

export type StudioComponentSubmission = {
  id: string;
  component_id: string;
  section: string;
  title: string;
  change_summary?: string | null;
  status: 'draft' | 'submitted' | 'approved' | 'rejected' | string;
  created_at: number;
  updated_at: number;
  reviewed_at?: number | null;
  review_note?: string | null;
  contributor_name?: string | null;
  originalComponent?: Record<string, unknown> | null;
  modifiedComponent?: Record<string, unknown> | null;
  diff?: { changeCount?: number; summary?: string } | null;
};

export async function fetchMyComponentSubmissions(sessionUserId: string): Promise<StudioComponentSubmission[]> {
  const data = await studioFetch(sessionUserId, '/api/studio/components/submissions/mine');
  return Array.isArray(data.items) ? data.items : [];
}

export async function fetchComponentSubmissionsAdmin(
  sessionUserId: string,
  opts?: { status?: string }
): Promise<StudioComponentSubmission[]> {
  const q = opts?.status ? `?status=${encodeURIComponent(opts.status)}` : '';
  const data = await studioFetch(sessionUserId, `/api/studio/admin/component-submissions${q}`);
  return Array.isArray(data.items) ? data.items : [];
}

export async function approveComponentSubmissionAdmin(
  sessionUserId: string,
  submissionId: string,
  reviewNote?: string
) {
  return studioFetch(sessionUserId, `/api/studio/admin/component-submissions/${submissionId}/approve`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote: reviewNote || '' }),
  });
}

export async function rejectComponentSubmissionAdmin(
  sessionUserId: string,
  submissionId: string,
  reviewNote?: string
) {
  return studioFetch(sessionUserId, `/api/studio/admin/component-submissions/${submissionId}/reject`, {
    method: 'POST',
    body: JSON.stringify({ reviewNote: reviewNote || '' }),
  });
}
