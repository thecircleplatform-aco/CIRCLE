import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';
import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { readJsonObjectSafe } from './httpJson';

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
    throw new Error(
      apiErrorOrHttpFallback(typeof data.error === 'string' ? data.error : undefined, `${label} HTTP ${res.status}`)
    );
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
