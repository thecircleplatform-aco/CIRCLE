import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { readJsonObjectSafe } from './httpJson';
import type { CircleCertificateInfo } from './circleSpacesApi';

export type CreatorStudioApplication = {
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
  onboardingStep: number;
  submittedAt: number | null;
  payload: CreatorStudioPayload;
  timeline: CreatorStudioStatusEvent[];
  createdAt: number;
  updatedAt: number;
};

export type CreatorStudioPayload = {
  purpose: { useType: 'personal' | 'business' | '' };
  identity: { fullName: string; email: string; creatorTagline?: string };
  portfolio: { portfolioUrl?: string | null; motivation: string; experience?: string };
  branding: { logoUrl?: string | null; bannerUrl?: string | null; pitchDeckUrl?: string | null };
  circlePlan: {
    plannedCircleName: string;
    plannedCircleNiche: string;
    plannedMemberRange: string;
    growthPlan?: string;
  };
  teamPlan: { expectedAdminCount: number; rolesExpectation?: string };
  monetization: { revenueModels: string[]; adRevenuePreference?: string; notes?: string };
  classification: { circleType: string; country?: string; operatingRegion?: string; primaryLanguage?: string };
  intent: { purposeStatement: string; primaryOutcomes: string[]; targetAudience: string; memberExclusions?: string };
  organizationProfile: {
    orgName?: string;
    websiteUrl?: string | null;
    linkedinUrl?: string | null;
    industryTags: string[];
    orgStage?: string;
    orgSize?: string;
  };
  programPlan: { contentFormats: string[]; cadence?: string; launchPlan30d?: string };
  governance: { adminStructure?: string; moderationStyle?: string; escalationPolicy?: string };
  growthMetrics: { goal30d?: string; goal90d?: string; activationPlan?: string; qualitySignals: string[] };
  verification: { proofLinks: string[]; approvalJustification: string };
};

export type CreatorStudioStatusEvent = {
  at: number;
  status: 'pending' | 'approved' | 'rejected';
  action: string;
  by?: string;
};

export type CreatorStudioCircle = {
  id: string;
  slug: string;
  title: string;
  chat_id: string;
  sort_order: number;
  icon_url: string | null;
  banner_url: string | null;
  rules_text: string | null;
  member_count: number;
  created_at: number;
  badge_label?: string;
  assigned_at?: number;
};

async function studioFetch(
  sessionUserId: string,
  path: string,
  init?: RequestInit,
  label = 'creator_studio'
): Promise<Record<string, unknown>> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}${path}`, {
    ...init,
    headers: { ...sessionHeaders(sessionUserId), ...(init?.headers || {}) },
  });
  const data = await readJsonObjectSafe(res, label);
  if (!res.ok) {
    const code = typeof data.error === 'string' ? data.error : undefined;
    const reason = typeof data.reason === 'string' ? data.reason : undefined;
    const err = new Error(apiErrorOrHttpFallback(code, `${label} HTTP ${res.status}`)) as Error & {
      code?: string;
      reason?: string;
    };
    err.code = code;
    err.reason = reason;
    throw err;
  }
  return data;
}

export async function fetchCreatorStudioEligibility(sessionUserId: string): Promise<{
  creatorVerified: boolean;
  canOpenStudio: boolean;
  application: CreatorStudioApplication | null;
}> {
  const data = await studioFetch(sessionUserId, '/api/creator-studio/eligibility', undefined, 'creator_studio_eligibility');
  return {
    creatorVerified: Boolean(data.creatorVerified),
    canOpenStudio: Boolean(data.canOpenStudio),
    application: (data.application || null) as CreatorStudioApplication | null,
  };
}

export async function fetchCreatorStudioPortal(sessionUserId: string): Promise<{
  creatorVerified: boolean;
  canOpenStudio: boolean;
  application: CreatorStudioApplication | null;
  portal: {
    status: string;
    onboardingStep: number;
    submittedAt: number | null;
    timeline: CreatorStudioStatusEvent[];
    latestPayload: CreatorStudioPayload;
    reviewNote: string | null;
  };
}> {
  const data = await studioFetch(sessionUserId, '/api/creator-studio/portal', undefined, 'creator_studio_portal');
  return {
    creatorVerified: Boolean(data.creatorVerified),
    canOpenStudio: Boolean(data.canOpenStudio),
    application: (data.application || null) as CreatorStudioApplication | null,
    portal: (data.portal || {}) as {
      status: string;
      onboardingStep: number;
      submittedAt: number | null;
      timeline: CreatorStudioStatusEvent[];
      latestPayload: CreatorStudioPayload;
      reviewNote: string | null;
    },
  };
}

export async function saveCreatorStudioDraft(
  sessionUserId: string,
  payload: { step: number; payload: CreatorStudioPayload }
): Promise<CreatorStudioApplication> {
  const data = await studioFetch(
    sessionUserId,
    '/api/creator-studio/draft',
    { method: 'PUT', body: JSON.stringify(payload) },
    'creator_studio_draft'
  );
  return data.application as CreatorStudioApplication;
}

export async function submitCreatorStudioFinal(sessionUserId: string): Promise<CreatorStudioApplication> {
  const data = await studioFetch(
    sessionUserId,
    '/api/creator-studio/submit',
    { method: 'POST', body: '{}' },
    'creator_studio_submit'
  );
  return data.application as CreatorStudioApplication;
}

export async function deleteCreatorStudioApplication(sessionUserId: string): Promise<void> {
  await studioFetch(
    sessionUserId,
    '/api/creator-studio/application',
    { method: 'DELETE' },
    'creator_studio_delete'
  );
}

export async function submitCreatorStudioApplication(
  sessionUserId: string,
  payload: {
    fullName: string;
    email: string;
    portfolioUrl?: string;
    motivation: string;
    experience?: string;
  }
): Promise<CreatorStudioApplication> {
  const data = await studioFetch(
    sessionUserId,
    '/api/creator-studio/apply',
    { method: 'POST', body: JSON.stringify(payload) },
    'creator_studio_apply'
  );
  return data.application as CreatorStudioApplication;
}

export async function fetchCreatorStudioCircles(sessionUserId: string): Promise<CreatorStudioCircle[]> {
  const data = await studioFetch(sessionUserId, '/api/creator-studio/circles', undefined, 'creator_studio_circles');
  return Array.isArray(data.circles) ? (data.circles as CreatorStudioCircle[]) : [];
}

export async function fetchMyStudioCircles(sessionUserId: string): Promise<CreatorStudioCircle[]> {
  const data = await studioFetch(sessionUserId, '/api/creator-studio/my-circles', undefined, 'creator_studio_my_circles');
  return Array.isArray(data.circles) ? (data.circles as CreatorStudioCircle[]) : [];
}

export async function checkCircleHandleAvailability(
  sessionUserId: string,
  slug: string
): Promise<{ ok: boolean; slug?: string; reason?: string }> {
  const safe = encodeURIComponent(slug.trim());
  const data = await studioFetch(
    sessionUserId,
    `/api/circles/handles/check?slug=${safe}`,
    undefined,
    'circle_handle_check'
  );
  return {
    ok: Boolean(data.ok),
    slug: typeof data.slug === 'string' ? data.slug : undefined,
    reason: typeof data.reason === 'string' ? data.reason : undefined,
  };
}

export async function publishPublicCircleFromStudio(
  sessionUserId: string,
  payload: {
    slug: string;
    name: string;
    info?: string;
    about?: string;
    iconUrl?: string | null;
    safety?: string;
    ghostEnabled?: boolean;
  }
): Promise<{ circle: CreatorStudioCircle | null; certificate: CircleCertificateInfo | null }> {
  const data = await studioFetch(
    sessionUserId,
    '/api/creator-studio/public-circles/publish',
    { method: 'POST', body: JSON.stringify(payload) },
    'creator_studio_publish'
  );
  const certRaw = data.certificate as Record<string, unknown> | null | undefined;
  const certificate: CircleCertificateInfo | null = certRaw
    ? {
        id: String(certRaw.id ?? ''),
        status: (certRaw.status as CircleCertificateInfo['status']) || 'approved',
        licenseNumber: certRaw.licenseNumber != null ? String(certRaw.licenseNumber) : null,
        issuedBy: String(certRaw.issuedBy ?? 'ACO Network · Circle Platform'),
        issuerMotherNetwork: String(certRaw.issuerMotherNetwork ?? 'ACO'),
        issuerPlatform: String(certRaw.issuerPlatform ?? 'Circle'),
        platformLiabilityPct: Number(certRaw.platformLiabilityPct ?? 0),
        adminLiabilityPct: Number(certRaw.adminLiabilityPct ?? 0),
        approvedAt: certRaw.approvedAt != null ? Number(certRaw.approvedAt) : null,
        signedByFounder: String(certRaw.signedByFounder ?? 'ACO Network'),
        signedByCofounder: String(certRaw.signedByCofounder ?? 'Circle Platform'),
        signatureHash: certRaw.signatureHash != null ? String(certRaw.signatureHash) : null,
        letterPreview: String(certRaw.letterPreview ?? ''),
        letterBody:
          certRaw.letterBody && typeof certRaw.letterBody === 'object'
            ? {
                headline: String((certRaw.letterBody as Record<string, unknown>).headline ?? ''),
                summary: String((certRaw.letterBody as Record<string, unknown>).summary ?? ''),
                paragraphs: Array.isArray((certRaw.letterBody as Record<string, unknown>).paragraphs)
                  ? ((certRaw.letterBody as Record<string, unknown>).paragraphs as unknown[]).map((p) => String(p))
                  : [],
                tags: Array.isArray((certRaw.letterBody as Record<string, unknown>).tags)
                  ? ((certRaw.letterBody as Record<string, unknown>).tags as unknown[]).map((t) => String(t))
                  : [],
                aiGenerated: Boolean((certRaw.letterBody as Record<string, unknown>).aiGenerated),
              }
            : null,
        reviewNotes: certRaw.reviewNotes != null ? String(certRaw.reviewNotes) : null,
      }
    : null;
  return {
    circle: (data.circle || null) as CreatorStudioCircle | null,
    certificate,
  };
}

export async function createCreatorStudioCircle(
  sessionUserId: string,
  payload: {
    title: string;
    slug?: string;
    id?: string;
    iconUrl?: string | null;
    bannerUrl?: string | null;
    rulesText?: string | null;
    sortOrder?: number;
  }
): Promise<CreatorStudioCircle | null> {
  const data = await studioFetch(
    sessionUserId,
    '/api/creator-studio/circles',
    { method: 'POST', body: JSON.stringify(payload) },
    'creator_studio_circle_create'
  );
  return (data.circle || null) as CreatorStudioCircle | null;
}
