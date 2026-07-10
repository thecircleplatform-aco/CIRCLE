import type { CircleCertificateInfo } from './circleSpacesApi';
import { apiListingToMartListing, type MartListing } from './circleMartCatalog';
import { sessionHeaders } from './circleSession';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { readJsonObjectSafe } from './httpJson';

export type AdminMe = {
  userId: string;
  displayName: string;
  email: string | null;
  roles: string[];
  allowlistAccess: boolean;
  isSuperAdmin: boolean;
  devMode?: boolean;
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

export type DashboardCounts = {
  users: number;
  pendingReports: number;
  events24h: number;
  drops24h: number;
  activeUsersToday: number;
  aiReviewPending: number;
};

export type FunnelMetrics = {
  window: string;
  signups: number;
  activeSessions: number;
  dropsCreated: number;
  reportsCreated: number;
};

export type LiveStatusSeriesPoint = { at: number; label: string; value: number };

export type LiveStatusModule = {
  total: number;
  previousTotal: number;
  speedPct: number;
  series: LiveStatusSeriesPoint[];
};

export type AdminLiveStatusAnalytics = {
  range: string;
  bucketMs: number;
  windowMs: number;
  startMs: number;
  endMs: number;
  modules: {
    drops: LiveStatusModule;
    explore: LiveStatusModule;
    chats: LiveStatusModule;
    voiceRooms: LiveStatusModule;
  };
  live: { activeVoiceRoomsNow: number };
};

export type UserAdminRow = {
  userId: string;
  displayName: string;
  email: string | null;
  circleId: string | null;
  accountStatus: string;
  createdAt: number;
  avatarUrl: string | null;
  mobileFingerprint: string | null;
  roles: string[];
  country?: string | null;
  translationLang?: string | null;
  paid?: boolean;
  flagReason?: string | null;
  flagCreatedAt?: number | null;
  flagId?: string | null;
};

export type AdminUserListSegment = 'all' | 'banned' | 'paid' | 'free' | 'flagged';

export type AdminUsersInsights = {
  totals: {
    users: number;
    activeUsers: number;
    bannedUsers: number;
    freeUsers: number;
    paidUsers: number;
    flaggedUsers: number;
    helpThreadsOpen: number;
  };
  topCountries: { key: string; count: number }[];
  topLanguages: { key: string; count: number }[];
  deviceSplit: { key: string; count: number }[];
};

export type AdminSupportQueueItem = {
  userId: string;
  displayName: string;
  chatId: string;
  country: string | null;
  lastActivityAt: number;
  lastMessageText: string;
  unreadCount: number;
};

export type DropModerationItem = {
  id: string;
  author_user_id: string;
  text: string;
  post_type: string;
  moderation_state: 'ok' | 'review' | 'blocked';
  reach_state: 'normal' | 'limited' | 'frozen';
  visibility_score: number;
  ai_risk_score: number;
  view_count: number;
  created_at: number;
  image_url: string | null;
  video_url: string | null;
  author_display_name: string;
  pending_reports: number;
};

export type AiReviewItem = {
  id: string;
  post_id: string;
  kind: string;
  score: number;
  payload_json: string;
  status: string;
  created_at: number;
  post_preview: string;
  author_name: string;
};

export type DropAnalytics = {
  engagement: { window: string; likes: number; replies: number; saves: number; posts: number };
  topCreators: { user_id: string; display_name: string; post_count: number }[];
};

export type AuditLogItem = {
  id: string;
  actor_user_id: string | null;
  action: string;
  target_type: string;
  target_id: string | null;
  metadata_json: string | null;
  trace_id: string | null;
  created_at: number;
};

export type CircleAdminRow = {
  id: string;
  slug: string;
  title: string;
  chat_id: string;
  sort_order: number;
  icon_url: string | null;
  banner_url: string | null;
  rules_text: string | null;
  member_count: number;
  admin_count?: number;
  created_at: number;
};

export type CircleBoundAdmin = {
  circle_id: string;
  user_id: string;
  badge_label: string;
  created_at: number;
  granted_by_user_id: string | null;
  display_name: string;
  email: string | null;
  avatar_url: string | null;
  account_status: string;
};

export type CircleAdminCandidate = {
  user_id: string;
  display_name: string;
  email: string | null;
  avatar_url: string | null;
  account_status: string;
  circle_id: string | null;
  is_bound_admin: number;
  badge_label: string;
};

export type AdminUserDropsStats = {
  postCount: number;
  warningCount: number;
  reportsAsTarget: number;
};

export type AdminUserStorageUsage = {
  totalFiles: number;
  approxStoredBytes: number;
  buckets: {
    messages: { files: number; approxBytes: number };
    feedPosts: { files: number; approxBytes: number };
    posts: { files: number; approxBytes: number };
  };
};

export type CreatorStudioAdminApplication = {
  id: string;
  userId: string;
  status: 'pending' | 'approved' | 'rejected';
  fullName: string;
  email: string;
  portfolioUrl: string | null;
  motivation: string;
  experience: string | null;
  reviewNote: string | null;
  reviewedBy: string | null;
  reviewedAt: number | null;
  onboardingStep?: number;
  submittedAt?: number | null;
  payload?: {
    identity?: { fullName?: string; email?: string; creatorTagline?: string };
    portfolio?: { portfolioUrl?: string; motivation?: string; experience?: string };
    branding?: { logoUrl?: string; bannerUrl?: string; pitchDeckUrl?: string };
    circlePlan?: { plannedCircleName?: string; plannedCircleNiche?: string; plannedMemberRange?: string };
    teamPlan?: { expectedAdminCount?: number; rolesExpectation?: string };
    monetization?: { revenueModels?: string[]; adRevenuePreference?: string; notes?: string };
    purpose?: { useType?: 'personal' | 'business' | '' };
    classification?: { circleType?: string; operatingRegion?: string; primaryLanguage?: string };
    intent?: { purposeStatement?: string; primaryOutcomes?: string[]; targetAudience?: string };
    organizationProfile?: { orgName?: string; websiteUrl?: string; linkedinUrl?: string; orgStage?: string };
    programPlan?: { cadence?: string; launchPlan30d?: string };
    governance?: { moderationStyle?: string; adminStructure?: string };
    verification?: { proofLinks?: string[]; approvalJustification?: string };
  };
  reviewSummary?: {
    useType?: 'personal' | 'business' | null;
    circleType?: string | null;
    orgStage?: string | null;
    moderationStyle?: string | null;
    expectedAdminCount?: number;
    monetizationIntent?: string[];
    verificationProvided?: boolean;
  };
  scorecard?: { clarity?: number; readiness?: number; safety?: number; evidence?: number };
  timeline?: Array<{ at: number; status: string; action: string }>;
  createdAt: number;
  updatedAt: number;
  user?: {
    displayName: string;
    circleId: string | null;
    avatarUrl: string | null;
  };
};

export type AdminDownloadAction = {
  label: string;
  href: string;
  variant?: string;
};

export type AdminDownloadLink = {
  id: string;
  name: string;
  detail: string;
  actions: AdminDownloadAction[];
};

export type AdminCmsBlogPost = {
  slug: string;
  title: string;
  published_at: number;
  updated_at: number | null;
  category: string;
  excerpt: string;
  featured: number;
  /** 1 = show in mobile app “What’s new” (admin Web Control → News & updates). */
  app_whats_new: number;
  dek: string | null;
  body_html: string;
  cover_image_url: string | null;
  /** `draft` | `published` */
  status?: 'draft' | 'published';
};

export type AdminPricingPlan = {
  id: string;
  name: string;
  priceText: string;
  periodText: string;
  description: string;
  ctaLabel: string;
  ctaUrl: string;
  comingSoon: boolean;
  comingSoonBadge?: string;
};

async function adminFetch(
  sessionUserId: string,
  path: string,
  init?: RequestInit,
  label = 'admin'
): Promise<Record<string, unknown>> {
  const primary = circleApiBaseUrl();
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  let lastErr: Error | null = null;

  for (const api of bases) {
    const headers = sessionHeaders(sessionUserId);
    headers['x-trace-id'] = `admin-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
    try {
      const res = await fetch(`${api}${path}`, {
        ...init,
        headers: { ...headers, ...(init?.headers || {}) },
      });
      const data = await readJsonObjectSafe(res, label);
      if (res.ok) return data;

      const code = typeof data.error === 'string' ? data.error : undefined;
      const msg = apiErrorOrHttpFallback(code, `${label} HTTP ${res.status}`);
      // In web dev, primary API can be remote and miss local-only admin routes.
      // If that happens, try local fallbacks before surfacing not_found.
      if (code === 'not_found' && api === primary) {
        lastErr = new Error(msg);
        continue;
      }
      throw new Error(msg);
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr || new Error(`${label} failed`);
}

export async function fetchAdminMe(sessionUserId: string): Promise<AdminMe | null> {
  try {
    const data = await adminFetch(sessionUserId, '/api/admin/me', undefined, 'admin_me');
    const admin = data.admin as AdminMe | undefined;
    return admin ?? null;
  } catch {
    return null;
  }
}

export async function fetchAdminModerationReports(
  sessionUserId: string,
  opts?: { status?: string; limit?: number }
): Promise<ModerationReportItem[]> {
  const q = new URLSearchParams();
  if (opts?.status !== undefined) q.set('status', opts.status);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const qs = q.toString();
  const data = await adminFetch(sessionUserId, `/api/admin/moderation/reports${qs ? `?${qs}` : ''}`, undefined, 'admin_reports');
  return Array.isArray(data.items) ? (data.items as ModerationReportItem[]) : [];
}

export async function postAdminModerationReportAction(
  sessionUserId: string,
  reportId: string,
  status: 'resolved' | 'rejected'
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/moderation/reports/${encodeURIComponent(reportId)}/action`,
    {
    method: 'POST',
      body: JSON.stringify({ status }),
    },
    'admin_report_action'
  );
}

export async function fetchAdminOverview(sessionUserId: string): Promise<DashboardCounts> {
  const data = await adminFetch(sessionUserId, '/api/admin/overview', undefined, 'admin_overview');
  return (data.counts || {}) as DashboardCounts;
}

export async function fetchAdminFunnel(sessionUserId: string): Promise<FunnelMetrics> {
  const data = await adminFetch(sessionUserId, '/api/admin/analytics/funnel', undefined, 'admin_funnel');
  return (data.funnel || {}) as FunnelMetrics;
}

export async function fetchAdminLiveStatus(
  sessionUserId: string,
  range: '24h' | '7d' | '30d' | '90d' = '7d'
): Promise<AdminLiveStatusAnalytics> {
  const q = new URLSearchParams({ range });
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/analytics/live-status?${q.toString()}`,
    undefined,
    'admin_live_status'
  );
  const a = data.analytics as AdminLiveStatusAnalytics | undefined;
  if (!a?.modules) {
    throw new Error('admin_live_status: missing analytics');
  }
  return a;
}

export async function fetchAdminUsers(
  sessionUserId: string,
  opts?: { search?: string; limit?: number; segment?: AdminUserListSegment }
): Promise<UserAdminRow[]> {
  const q = new URLSearchParams();
  if (opts?.search) q.set('search', opts.search);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  if (opts?.segment && opts.segment !== 'all') q.set('segment', opts.segment);
  const data = await adminFetch(sessionUserId, `/api/admin/users${q.toString() ? `?${q}` : ''}`, undefined, 'admin_users');
  return Array.isArray(data.users) ? (data.users as UserAdminRow[]) : [];
}

export async function fetchAdminUsersInsights(sessionUserId: string): Promise<AdminUsersInsights> {
  const data = await adminFetch(sessionUserId, '/api/admin/users/insights', undefined, 'admin_users_insights');
  const insights = data.insights as AdminUsersInsights | undefined;
  if (!insights?.totals) {
    throw new Error('admin_users_insights: missing payload');
  }
  return insights;
}

export async function fetchAdminSupportQueue(
  sessionUserId: string,
  opts?: { limit?: number }
): Promise<AdminSupportQueueItem[]> {
  const q = new URLSearchParams();
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const qs = q.toString();
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/support/queue${qs ? `?${qs}` : ''}`,
    undefined,
    'admin_support_queue'
  );
  return Array.isArray(data.items) ? (data.items as AdminSupportQueueItem[]) : [];
}

export async function fetchCreatorStudioApplicationsAdmin(
  sessionUserId: string,
  opts?: { status?: 'pending' | 'approved' | 'rejected' | ''; limit?: number }
): Promise<CreatorStudioAdminApplication[]> {
  const q = new URLSearchParams();
  if (opts?.status) q.set('status', opts.status);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/creator-studio/applications${q.toString() ? `?${q}` : ''}`,
    undefined,
    'admin_creator_studio_applications'
  );
  return Array.isArray(data.items) ? (data.items as CreatorStudioAdminApplication[]) : [];
}

export async function approveCreatorStudioApplicationAdmin(
  sessionUserId: string,
  applicationId: string,
  reviewNote?: string
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/creator-studio/applications/${encodeURIComponent(applicationId)}/approve`,
    { method: 'POST', body: JSON.stringify({ reviewNote: reviewNote || '' }) },
    'admin_creator_studio_approve'
  );
}

export async function rejectCreatorStudioApplicationAdmin(
  sessionUserId: string,
  applicationId: string,
  reviewNote?: string
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/creator-studio/applications/${encodeURIComponent(applicationId)}/reject`,
    { method: 'POST', body: JSON.stringify({ reviewNote: reviewNote || '' }) },
    'admin_creator_studio_reject'
  );
}

export async function postAdminUserFlag(sessionUserId: string, userId: string, reason: string): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/flag`,
    { method: 'POST', body: JSON.stringify({ reason }) },
    'admin_user_flag'
  );
}

export async function deleteAdminUserFlag(sessionUserId: string, userId: string): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/flag`,
    { method: 'DELETE', body: '{}' },
    'admin_user_flag_clear'
  );
}

export async function postAdminUserAction(
  sessionUserId: string,
  userId: string,
  action: 'suspend' | 'unsuspend' | 'force-logout'
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/${action}`,
    { method: 'POST', body: '{}' },
    'admin_user_action'
  );
}

export async function postAdminUserWarn(sessionUserId: string, userId: string, message: string): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/warn`,
    { method: 'POST', body: JSON.stringify({ message }) },
    'admin_user_warn'
  );
}

export async function postAdminUserPostingMute(
  sessionUserId: string,
  userId: string,
  mutedUntilMs: number
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/posting-mute`,
    { method: 'POST', body: JSON.stringify({ mutedUntilMs }) },
    'admin_user_posting_mute'
  );
}

export async function postAdminRoleUpdate(
  sessionUserId: string,
  userId: string,
  role: 'admin' | 'superadmin',
  mode: 'grant' | 'revoke'
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/roles/${mode}`,
    { method: 'POST', body: JSON.stringify({ role }) },
    'admin_user_role'
  );
}

export async function createAdminUserFromDashboard(
  sessionUserId: string,
  payload: { displayName: string; email: string; password: string }
): Promise<{ userId: string; email: string; circleId: string } | null> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/users/create-admin',
    { method: 'POST', body: JSON.stringify(payload) },
    'admin_create_admin_user'
  );
  return (data.user || null) as { userId: string; email: string; circleId: string } | null;
}

export async function fetchDropsModerationQueue(
  sessionUserId: string,
  limit = 80
): Promise<DropModerationItem[]> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/drops/moderation/queue?limit=${encodeURIComponent(String(limit))}`,
    undefined,
    'admin_drops_queue'
  );
  return Array.isArray(data.items) ? (data.items as DropModerationItem[]) : [];
}

export async function postDropModerationUpdate(
  sessionUserId: string,
  postId: string,
  patch: { moderationState?: 'ok' | 'review' | 'blocked'; reachState?: 'normal' | 'limited' | 'frozen' }
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/drops/${encodeURIComponent(postId)}/moderation`,
    { method: 'POST', body: JSON.stringify(patch) },
    'admin_drop_update'
  );
}

export async function fetchDropsAiReviewQueue(sessionUserId: string, limit = 50): Promise<AiReviewItem[]> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/drops/ai-review?limit=${encodeURIComponent(String(limit))}`,
    undefined,
    'admin_drops_ai_review'
  );
  return Array.isArray(data.items) ? (data.items as AiReviewItem[]) : [];
}

export async function postDropsAiReviewResolve(
  sessionUserId: string,
  id: string,
  status: 'dismissed' | 'confirmed'
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/drops/ai-review/${encodeURIComponent(id)}/resolve`,
    { method: 'POST', body: JSON.stringify({ status }) },
    'admin_drops_ai_review_resolve'
  );
}

export async function fetchDropsAnalytics(sessionUserId: string): Promise<DropAnalytics> {
  const data = await adminFetch(sessionUserId, '/api/admin/drops/analytics', undefined, 'admin_drops_analytics');
  return {
    engagement: (data.engagement || {}) as DropAnalytics['engagement'],
    topCreators: Array.isArray(data.topCreators) ? (data.topCreators as DropAnalytics['topCreators']) : [],
  };
}

export async function fetchAdminAuditLogs(sessionUserId: string, limit = 80): Promise<AuditLogItem[]> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/audit-logs?limit=${encodeURIComponent(String(limit))}`,
    undefined,
    'admin_audit_logs'
  );
  return Array.isArray(data.items) ? (data.items as AuditLogItem[]) : [];
}

export type PrivateCircleUpgradeApplication = {
  id: string;
  privateCircleId: string;
  applicantUserId: string;
  applicantName: string;
  circleTitle: string;
  communityCircleId: string;
  memberCount: number;
  status: string;
  trustScore: number;
  moderationScore: number;
  activityScore: number;
  reviewNotes: string | null;
  createdAt: number;
  reviewedAt: number | null;
};

export async function fetchAdminPrivateCircleUpgrades(
  sessionUserId: string,
  opts?: { status?: string; limit?: number }
): Promise<PrivateCircleUpgradeApplication[]> {
  const q = new URLSearchParams();
  if (opts?.status) q.set('status', opts.status);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/private-circle-upgrades${q.toString() ? `?${q}` : ''}`,
    undefined,
    'admin_pc_upgrades'
  );
  return Array.isArray(data.applications) ? (data.applications as PrivateCircleUpgradeApplication[]) : [];
}

export async function reviewAdminPrivateCircleUpgrade(
  sessionUserId: string,
  applicationId: string,
  payload: { approve: boolean; notes?: string }
): Promise<{ status: string; publicCircleId?: string; slug?: string }> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/private-circle-upgrades/${encodeURIComponent(applicationId)}/review`,
    { method: 'POST', body: JSON.stringify(payload) },
    'admin_pc_upgrade_review'
  );
  return {
    status: String(data.status ?? ''),
    publicCircleId: data.publicCircleId != null ? String(data.publicCircleId) : undefined,
    slug: data.slug != null ? String(data.slug) : undefined,
  };
}

export async function fetchAdminCircles(
  sessionUserId: string,
  opts?: { search?: string; limit?: number }
): Promise<CircleAdminRow[]> {
  const q = new URLSearchParams();
  if (opts?.search) q.set('search', opts.search);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles${q.toString() ? `?${q}` : ''}`,
    undefined,
    'admin_circles'
  );
  return Array.isArray(data.circles) ? (data.circles as CircleAdminRow[]) : [];
}

export async function createAdminCircle(
  sessionUserId: string,
  payload: {
    id?: string;
    slug?: string;
    title: string;
    sortOrder?: number;
    iconUrl?: string | null;
    bannerUrl?: string | null;
    rulesText?: string | null;
  }
): Promise<CircleAdminRow | null> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/circles',
    { method: 'POST', body: JSON.stringify(payload) },
    'admin_circle_create'
  );
  return (data.circle || null) as CircleAdminRow | null;
}

export async function updateAdminCircle(
  sessionUserId: string,
  circleId: string,
  payload: {
    slug?: string;
    title?: string;
    sortOrder?: number;
    iconUrl?: string | null;
    bannerUrl?: string | null;
    rulesText?: string | null;
  }
): Promise<CircleAdminRow | null> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'admin_circle_update'
  );
  return (data.circle || null) as CircleAdminRow | null;
}

export async function deleteAdminCircle(sessionUserId: string, circleId: string): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}`,
    { method: 'DELETE' },
    'admin_circle_delete'
  );
}

export async function fetchCircleAdmins(
  sessionUserId: string,
  circleId: string
): Promise<CircleBoundAdmin[]> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/admins`,
    undefined,
    'admin_circle_admins'
  );
  return Array.isArray(data.admins) ? (data.admins as CircleBoundAdmin[]) : [];
}

export async function fetchCircleAdminCandidates(
  sessionUserId: string,
  circleId: string,
  opts?: { search?: string; limit?: number }
): Promise<CircleAdminCandidate[]> {
  const q = new URLSearchParams();
  if (opts?.search) q.set('search', opts.search);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/admin-candidates${q.toString() ? `?${q}` : ''}`,
    undefined,
    'admin_circle_admin_candidates'
  );
  return Array.isArray(data.users) ? (data.users as CircleAdminCandidate[]) : [];
}

export async function bindCircleAdmin(
  sessionUserId: string,
  circleId: string,
  userId: string,
  badgeLabel = 'Circle Admin'
): Promise<CircleBoundAdmin | null> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/admins/${encodeURIComponent(userId)}`,
    { method: 'POST', body: JSON.stringify({ badgeLabel }) },
    'admin_circle_bind_admin'
  );
  return (data.admin || null) as CircleBoundAdmin | null;
}

export type CircleRegistryAdmin = {
  circleId: string;
  ownerUserId: string | null;
  ageRestriction: string;
  securityLevel: string;
  securityLevelOverride: string | null;
  foundedAt: number;
  updatedAt: number;
  securityComputed: string;
};

export type CircleRegistryBundle = {
  circle: {
    id: string;
    slug: string;
    title: string;
    iconUrl: string | null;
    bannerUrl: string | null;
    rulesText: string | null;
    memberCount: number;
    createdAt: number;
  };
  registry: CircleRegistryAdmin;
  certificate: CircleCertificateInfo | null;
  growth: { label: string; members7d: number; members30d: number; pct30d: number };
};

export async function fetchAdminCircleRegistry(
  sessionUserId: string,
  circleId: string
): Promise<CircleRegistryBundle> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/registry`,
    undefined,
    'admin_circle_registry'
  );
  return {
    circle: data.circle as CircleRegistryBundle['circle'],
    registry: data.registry as CircleRegistryAdmin,
    certificate: (data.certificate || null) as CircleCertificateInfo | null,
    growth: data.growth as CircleRegistryBundle['growth'],
  };
}

export async function updateAdminCircleRegistry(
  sessionUserId: string,
  circleId: string,
  payload: {
    title?: string;
    slug?: string;
    bannerUrl?: string | null;
    rulesText?: string | null;
    ownerUserId?: string | null;
    ageRestriction?: string;
    securityLevelOverride?: string | null;
  }
): Promise<CircleRegistryBundle> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/registry`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'admin_circle_registry_update'
  );
  return {
    circle: data.circle as CircleRegistryBundle['circle'],
    registry: data.registry as CircleRegistryAdmin,
    certificate: (data.certificate || null) as CircleCertificateInfo | null,
    growth: data.growth as CircleRegistryBundle['growth'],
  };
}

export async function postAdminCircleCertificate(
  sessionUserId: string,
  circleId: string,
  payload: {
    approve?: boolean;
    status?: string;
    reviewNotes?: string;
    platformLiabilityPct?: number;
    adminLiabilityPct?: number;
  }
): Promise<CircleCertificateInfo | null> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/certificate`,
    { method: 'POST', body: JSON.stringify(payload) },
    'admin_circle_certificate'
  );
  return (data.certificate || null) as CircleCertificateInfo | null;
}

export async function putAdminCircleCertificate(
  sessionUserId: string,
  circleId: string,
  payload: { status?: string; reviewNotes?: string; platformLiabilityPct?: number; adminLiabilityPct?: number }
): Promise<CircleCertificateInfo | null> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/certificate`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'admin_circle_certificate_update'
  );
  return (data.certificate || null) as CircleCertificateInfo | null;
}

export async function recomputeAdminCircleMetrics(
  sessionUserId: string,
  circleId: string
): Promise<{ label: string; members7d: number; members30d: number; pct30d: number }> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/metrics/recompute`,
    { method: 'POST', body: '{}' },
    'admin_circle_metrics'
  );
  return data.growth as { label: string; members7d: number; members30d: number; pct30d: number };
}

export async function unbindCircleAdmin(
  sessionUserId: string,
  circleId: string,
  userId: string
): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/circles/${encodeURIComponent(circleId)}/admins/${encodeURIComponent(userId)}`,
    { method: 'DELETE' },
    'admin_circle_unbind_admin'
  );
}

export async function fetchAdminUserDropsStats(
  sessionUserId: string,
  userId: string
): Promise<AdminUserDropsStats> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/drops-stats`,
    undefined,
    'admin_user_drops_stats'
  );
  return (data.stats || {}) as AdminUserDropsStats;
}

export async function fetchAdminUserStorageUsage(
  sessionUserId: string,
  userId: string
): Promise<AdminUserStorageUsage> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/users/${encodeURIComponent(userId)}/storage-usage`,
    undefined,
    'admin_user_storage_usage'
  );
  return (data.stats || {}) as AdminUserStorageUsage;
}

export async function fetchAdminDownloadLinks(sessionUserId: string): Promise<AdminDownloadLink[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/download-links',
    undefined,
    'admin_download_links'
  );
  return Array.isArray(data.links) ? (data.links as AdminDownloadLink[]) : [];
}

export async function updateAdminDownloadLinks(
  sessionUserId: string,
  links: AdminDownloadLink[]
): Promise<AdminDownloadLink[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/download-links',
    { method: 'PUT', body: JSON.stringify({ links }) },
    'admin_update_download_links'
  );
  return Array.isArray(data.links) ? (data.links as AdminDownloadLink[]) : [];
}

export async function fetchAdminCmsBlogPosts(
  sessionUserId: string,
  opts?: { search?: string; limit?: number; status?: 'draft' | 'published' | '' }
): Promise<AdminCmsBlogPost[]> {
  const q = new URLSearchParams();
  if (opts?.search) q.set('search', opts.search);
  if (opts?.limit != null) q.set('limit', String(opts.limit));
  if (opts?.status) q.set('status', opts.status);
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/content/blog-posts${q.toString() ? `?${q}` : ''}`,
    undefined,
    'admin_blog_posts'
  );
  return Array.isArray(data.items) ? (data.items as AdminCmsBlogPost[]) : [];
}

export async function createAdminCmsBlogPost(
  sessionUserId: string,
  payload: {
    slug?: string;
    title: string;
    category?: string;
    excerpt?: string;
    dek?: string | null;
    bodyHtml: string;
    coverImageUrl?: string | null;
    featured?: boolean;
    appWhatsNew?: boolean;
    status?: 'draft' | 'published';
    publish?: boolean;
  }
): Promise<AdminCmsBlogPost | null> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/blog-posts',
    { method: 'POST', body: JSON.stringify(payload) },
    'admin_blog_post_create'
  );
  return (data.post || null) as AdminCmsBlogPost | null;
}

export async function updateAdminCmsBlogPost(
  sessionUserId: string,
  slug: string,
  payload: {
    slug?: string;
    title?: string;
    category?: string;
    excerpt?: string;
    dek?: string | null;
    bodyHtml?: string;
    coverImageUrl?: string | null;
    featured?: boolean;
    appWhatsNew?: boolean;
    status?: 'draft' | 'published';
    publish?: boolean;
  }
): Promise<AdminCmsBlogPost | null> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/content/blog-posts/${encodeURIComponent(slug)}`,
    { method: 'PUT', body: JSON.stringify(payload) },
    'admin_blog_post_update'
  );
  return (data.post || null) as AdminCmsBlogPost | null;
}

export async function deleteAdminCmsBlogPost(sessionUserId: string, slug: string): Promise<void> {
  await adminFetch(
    sessionUserId,
    `/api/admin/content/blog-posts/${encodeURIComponent(slug)}`,
    { method: 'DELETE' },
    'admin_blog_post_delete'
  );
}

/** Super-admin only. Uses server DeepSeek (`DEEPSEEK_API_KEY`) to turn draft notes into HTML for the post body. */
export async function adminGenerateBlogHtmlFromDraft(
  sessionUserId: string,
  payload: { sourceText: string; title?: string; dek?: string; excerpt?: string }
): Promise<string> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/blog-html-ai',
    {
      method: 'POST',
      body: JSON.stringify({
        sourceText: payload.sourceText,
        title: payload.title,
        dek: payload.dek,
        excerpt: payload.excerpt,
      }),
    },
    'admin_blog_html_ai'
  );
  const html = data.html;
  if (typeof html !== 'string' || !html.trim()) {
    throw new Error('AI returned no HTML. Try again or shorten the draft.');
  }
  return html.trim();
}

export async function fetchAdminPricingPlans(sessionUserId: string): Promise<AdminPricingPlan[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/pricing-plans',
    undefined,
    'admin_pricing_plans'
  );
  return Array.isArray(data.plans) ? (data.plans as AdminPricingPlan[]) : [];
}

export async function updateAdminPricingPlans(
  sessionUserId: string,
  plans: AdminPricingPlan[]
): Promise<AdminPricingPlan[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/pricing-plans',
    { method: 'PUT', body: JSON.stringify({ plans }) },
    'admin_update_pricing_plans'
  );
  return Array.isArray(data.plans) ? (data.plans as AdminPricingPlan[]) : [];
}

export type AdminFaqItem = { id: string; question: string; answer: string };

export type AdminTeamMember = {
  id: string;
  name: string;
  role: string;
  bio: string;
  focus: string;
  /** `founder` | `cofounder` — golden badge on Help → Crew */
  badge?: string;
  imageSeed?: string;
  imageUrl?: string;
};

export type AdminAgentPrompts = {
  eddieSystemPrompt: string;
  ghostSystemPrompt: string;
};

export async function fetchAdminFaqItems(sessionUserId: string): Promise<AdminFaqItem[]> {
  const data = await adminFetch(sessionUserId, '/api/admin/content/faq-items', undefined, 'admin_faq_items');
  return Array.isArray(data.items) ? (data.items as AdminFaqItem[]) : [];
}

export async function updateAdminFaqItems(sessionUserId: string, items: AdminFaqItem[]): Promise<AdminFaqItem[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/faq-items',
    { method: 'PUT', body: JSON.stringify({ items }) },
    'admin_update_faq_items'
  );
  return Array.isArray(data.items) ? (data.items as AdminFaqItem[]) : [];
}

export async function fetchAdminTeamMembers(sessionUserId: string): Promise<AdminTeamMember[]> {
  const data = await adminFetch(sessionUserId, '/api/admin/content/team-members', undefined, 'admin_team_members');
  return Array.isArray(data.members) ? (data.members as AdminTeamMember[]) : [];
}

export async function updateAdminTeamMembers(
  sessionUserId: string,
  members: AdminTeamMember[]
): Promise<AdminTeamMember[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/team-members',
    { method: 'PUT', body: JSON.stringify({ members }) },
    'admin_update_team_members'
  );
  return Array.isArray(data.members) ? (data.members as AdminTeamMember[]) : [];
}

export async function fetchAdminAgentPrompts(sessionUserId: string): Promise<AdminAgentPrompts> {
  const data = await adminFetch(sessionUserId, '/api/admin/content/agent-prompts', undefined, 'admin_agent_prompts');
  return {
    eddieSystemPrompt: typeof data.eddieSystemPrompt === 'string' ? data.eddieSystemPrompt : '',
    ghostSystemPrompt: typeof data.ghostSystemPrompt === 'string' ? data.ghostSystemPrompt : '',
  };
}

export async function updateAdminAgentPrompts(
  sessionUserId: string,
  prompts: AdminAgentPrompts
): Promise<AdminAgentPrompts> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/agent-prompts',
    {
      method: 'PUT',
      body: JSON.stringify({
        eddieSystemPrompt: prompts.eddieSystemPrompt,
        ghostSystemPrompt: prompts.ghostSystemPrompt,
      }),
    },
    'admin_update_agent_prompts'
  );
  return {
    eddieSystemPrompt: typeof data.eddieSystemPrompt === 'string' ? data.eddieSystemPrompt : '',
    ghostSystemPrompt: typeof data.ghostSystemPrompt === 'string' ? data.ghostSystemPrompt : '',
  };
}

export async function fetchAdminAiSupportKnowledge(sessionUserId: string): Promise<string> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/ai-support-knowledge',
    undefined,
    'admin_ai_support_knowledge_get'
  );
  return typeof data.markdown === 'string' ? data.markdown : '';
}

export async function updateAdminAiSupportKnowledge(
  sessionUserId: string,
  markdown: string
): Promise<string> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/content/ai-support-knowledge',
    {
      method: 'PUT',
      body: JSON.stringify({ markdown }),
    },
    'admin_ai_support_knowledge_put'
  );
  return typeof data.markdown === 'string' ? data.markdown : '';
}

export async function adminFetchMartListings(
  sessionUserId: string,
  opts?: { status?: string; limit?: number }
): Promise<MartListing[]> {
  const params = new URLSearchParams();
  if (opts?.status) params.set('status', opts.status);
  if (opts?.limit) params.set('limit', String(opts.limit));
  const qs = params.toString();
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/mart/listings${qs ? `?${qs}` : ''}`,
    undefined,
    'admin_mart_listings'
  );
  const items = Array.isArray(data.listings) ? data.listings : [];
  return items.map((row) => apiListingToMartListing(row as Record<string, unknown>));
}

export async function adminModerateMartListing(
  sessionUserId: string,
  listingId: string,
  action: string
): Promise<MartListing> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/mart/listings/${encodeURIComponent(listingId)}/moderate`,
    { method: 'POST', body: JSON.stringify({ action }) },
    'admin_mart_moderate'
  );
  const listing = data.listing as Record<string, unknown> | undefined;
  if (!listing) throw new Error('invalid_listing');
  return apiListingToMartListing(listing);
}

export type AdminSystemHealthSummary = {
  ok: boolean;
  timestamp: number;
  uptimeSeconds: number;
  nodeVersion: string;
  database: { ok: boolean; host: string };
  r2: { configured: boolean };
  translationService: { configured: boolean };
  companionAi: { configured: boolean };
  websocket: { mode: string; sharesHttpPort: boolean; port: number };
  queues: { status: string; detail: string };
  errors: { note: string };
};

export type AdminMaintenanceConfig = {
  enabled: boolean;
  message: string;
};

export async function fetchAdminSystemHealth(sessionUserId: string): Promise<AdminSystemHealthSummary> {
  const data = await adminFetch(sessionUserId, '/api/admin/system/health', undefined, 'admin_system_health');
  return (data.summary || {}) as AdminSystemHealthSummary;
}

export async function fetchAdminOpsFlags(sessionUserId: string): Promise<Record<string, unknown>> {
  const data = await adminFetch(sessionUserId, '/api/admin/ops/flags', undefined, 'admin_ops_flags_get');
  return (data.flags && typeof data.flags === 'object' ? data.flags : {}) as Record<string, unknown>;
}

export async function updateAdminOpsFlags(
  sessionUserId: string,
  flags: Record<string, unknown>
): Promise<void> {
  await adminFetch(
    sessionUserId,
    '/api/admin/ops/flags',
    { method: 'PUT', body: JSON.stringify({ flags }) },
    'admin_ops_flags_put'
  );
}

export async function fetchAdminMaintenance(sessionUserId: string): Promise<AdminMaintenanceConfig> {
  const data = await adminFetch(sessionUserId, '/api/admin/ops/maintenance', undefined, 'admin_ops_maintenance_get');
  const m = data.maintenance as AdminMaintenanceConfig | undefined;
  return { enabled: Boolean(m?.enabled), message: String(m?.message || '') };
}

export async function updateAdminMaintenance(
  sessionUserId: string,
  maintenance: AdminMaintenanceConfig
): Promise<AdminMaintenanceConfig> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/ops/maintenance',
    { method: 'PUT', body: JSON.stringify(maintenance) },
    'admin_ops_maintenance_put'
  );
  const m = data.maintenance as AdminMaintenanceConfig | undefined;
  return { enabled: Boolean(m?.enabled), message: String(m?.message || '') };
}

export async function fetchAdminDropsContentLimits(sessionUserId: string): Promise<Record<string, unknown>> {
  const data = await adminFetch(sessionUserId, '/api/admin/drops/content-limits', undefined, 'admin_drops_limits_get');
  return (data.limits && typeof data.limits === 'object' ? data.limits : {}) as Record<string, unknown>;
}

export async function updateAdminDropsContentLimits(
  sessionUserId: string,
  limits: Record<string, unknown>
): Promise<void> {
  await adminFetch(
    sessionUserId,
    '/api/admin/drops/content-limits',
    { method: 'PUT', body: JSON.stringify({ limits }) },
    'admin_drops_limits_put'
  );
}

export type AdminCircleCatalogItem = {
  id: string;
  slug: string;
  title: string;
  description: string;
  iconUrl: string | null;
  bannerUrl: string | null;
  kind: string;
  status: string;
  sortOrder: number;
};

export async function adminFetchCircleCatalog(
  sessionUserId: string,
  opts?: { status?: string }
): Promise<AdminCircleCatalogItem[]> {
  const params = new URLSearchParams();
  if (opts?.status) params.set('status', opts.status);
  const qs = params.toString();
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circle-catalog${qs ? `?${qs}` : ''}`,
    undefined,
    'admin_circle_catalog_list'
  );
  return Array.isArray(data.items) ? (data.items as AdminCircleCatalogItem[]) : [];
}

export async function adminUpsertCircleCatalogItem(
  sessionUserId: string,
  payload: {
    id?: string;
    slug?: string;
    title: string;
    description?: string;
    kind: string;
    status?: string;
    sortOrder?: number;
  }
): Promise<AdminCircleCatalogItem> {
  const data = await adminFetch(
    sessionUserId,
    payload.id ? `/api/admin/circle-catalog/${encodeURIComponent(payload.id)}` : '/api/admin/circle-catalog',
    {
      method: payload.id ? 'PUT' : 'POST',
      body: JSON.stringify(payload),
    },
    'admin_circle_catalog_upsert'
  );
  return data.item as AdminCircleCatalogItem;
}

export async function adminSetCircleCatalogStatus(
  sessionUserId: string,
  itemId: string,
  status: string
): Promise<AdminCircleCatalogItem> {
  const data = await adminFetch(
    sessionUserId,
    `/api/admin/circle-catalog/${encodeURIComponent(itemId)}/status`,
    { method: 'POST', body: JSON.stringify({ status }) },
    'admin_circle_catalog_status'
  );
  return data.item as AdminCircleCatalogItem;
}

export async function adminSeedCircleCatalogDefaults(sessionUserId: string): Promise<AdminCircleCatalogItem[]> {
  const data = await adminFetch(
    sessionUserId,
    '/api/admin/circle-catalog/seed-defaults',
    { method: 'POST', body: JSON.stringify({}) },
    'admin_circle_catalog_seed'
  );
  return Array.isArray(data.items) ? (data.items as AdminCircleCatalogItem[]) : [];
}
