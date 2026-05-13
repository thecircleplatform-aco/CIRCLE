const crypto = require('crypto');
const { one, many, q } = require('./db');

function now() {
  return Date.now();
}

function normalizeText(value, max = 4000) {
  return String(value || '').trim().slice(0, max);
}

function parseJson(value, fallback) {
  try {
    const parsed = JSON.parse(String(value || ''));
    return parsed && typeof parsed === 'object' ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function normalizeOptionalUrl(value) {
  const raw = normalizeText(value, 2048);
  if (!raw) return null;
  if (!/^https?:\/\/\S+$/i.test(raw)) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  return raw;
}

function normalizeDraftPayload(raw = {}) {
  const purpose = raw.purpose && typeof raw.purpose === 'object' ? raw.purpose : {};
  const identity = raw.identity && typeof raw.identity === 'object' ? raw.identity : {};
  const portfolio = raw.portfolio && typeof raw.portfolio === 'object' ? raw.portfolio : {};
  const branding = raw.branding && typeof raw.branding === 'object' ? raw.branding : {};
  const circlePlan = raw.circlePlan && typeof raw.circlePlan === 'object' ? raw.circlePlan : {};
  const teamPlan = raw.teamPlan && typeof raw.teamPlan === 'object' ? raw.teamPlan : {};
  const monetization = raw.monetization && typeof raw.monetization === 'object' ? raw.monetization : {};
  const classification = raw.classification && typeof raw.classification === 'object' ? raw.classification : {};
  const intent = raw.intent && typeof raw.intent === 'object' ? raw.intent : {};
  const organizationProfile =
    raw.organizationProfile && typeof raw.organizationProfile === 'object' ? raw.organizationProfile : {};
  const programPlan = raw.programPlan && typeof raw.programPlan === 'object' ? raw.programPlan : {};
  const governance = raw.governance && typeof raw.governance === 'object' ? raw.governance : {};
  const growthMetrics = raw.growthMetrics && typeof raw.growthMetrics === 'object' ? raw.growthMetrics : {};
  const verification = raw.verification && typeof raw.verification === 'object' ? raw.verification : {};
  return {
    purpose: {
      useType: (() => {
        const v = normalizeText(purpose.useType, 16);
        if (v === 'personal' || v === 'business') return v;
        const legacyType = normalizeText(classification.circleType, 48);
        if (legacyType.includes('business') || legacyType.includes('company') || legacyType.includes('startup')) return 'business';
        if (legacyType) return 'personal';
        return '';
      })(),
    },
    identity: {
      fullName: normalizeText(identity.fullName, 120),
      email: normalizeText(identity.email, 180).toLowerCase(),
      creatorTagline: normalizeText(identity.creatorTagline, 200),
    },
    portfolio: {
      portfolioUrl: normalizeOptionalUrl(portfolio.portfolioUrl),
      motivation: normalizeText(portfolio.motivation, 2400),
      experience: normalizeText(portfolio.experience, 2400),
    },
    branding: {
      logoUrl: normalizeOptionalUrl(branding.logoUrl),
      bannerUrl: normalizeOptionalUrl(branding.bannerUrl),
      pitchDeckUrl: normalizeOptionalUrl(branding.pitchDeckUrl),
    },
    circlePlan: {
      plannedCircleName: normalizeText(circlePlan.plannedCircleName, 120),
      plannedCircleNiche: normalizeText(circlePlan.plannedCircleNiche, 120),
      plannedMemberRange: normalizeText(circlePlan.plannedMemberRange, 80),
      growthPlan: normalizeText(circlePlan.growthPlan, 2000),
    },
    teamPlan: {
      expectedAdminCount: Math.max(1, Math.min(100, Number(teamPlan.expectedAdminCount) || 1)),
      rolesExpectation: normalizeText(teamPlan.rolesExpectation, 1200),
    },
    monetization: {
      revenueModels: Array.isArray(monetization.revenueModels)
        ? monetization.revenueModels.map((x) => normalizeText(x, 64)).filter(Boolean).slice(0, 12)
        : [],
      adRevenuePreference: normalizeText(monetization.adRevenuePreference, 1200),
      notes: normalizeText(monetization.notes, 1200),
    },
    classification: {
      circleType: normalizeText(classification.circleType, 48),
      country: normalizeText(classification.country, 64),
      operatingRegion: normalizeText(classification.operatingRegion, 120),
      primaryLanguage: normalizeText(classification.primaryLanguage, 64),
    },
    intent: {
      purposeStatement: normalizeText(intent.purposeStatement, 1400),
      primaryOutcomes: Array.isArray(intent.primaryOutcomes)
        ? intent.primaryOutcomes.map((x) => normalizeText(x, 64)).filter(Boolean).slice(0, 12)
        : [],
      targetAudience: normalizeText(intent.targetAudience, 1000),
      memberExclusions: normalizeText(intent.memberExclusions, 800),
    },
    organizationProfile: {
      orgName: normalizeText(organizationProfile.orgName, 160),
      websiteUrl: normalizeOptionalUrl(organizationProfile.websiteUrl),
      linkedinUrl: normalizeOptionalUrl(organizationProfile.linkedinUrl),
      industryTags: Array.isArray(organizationProfile.industryTags)
        ? organizationProfile.industryTags.map((x) => normalizeText(x, 48)).filter(Boolean).slice(0, 12)
        : [],
      orgStage: normalizeText(organizationProfile.orgStage, 32),
      orgSize: normalizeText(organizationProfile.orgSize, 32),
    },
    programPlan: {
      contentFormats: Array.isArray(programPlan.contentFormats)
        ? programPlan.contentFormats.map((x) => normalizeText(x, 48)).filter(Boolean).slice(0, 12)
        : [],
      cadence: normalizeText(programPlan.cadence, 32),
      launchPlan30d: normalizeText(programPlan.launchPlan30d, 1800),
    },
    governance: {
      adminStructure: normalizeText(governance.adminStructure, 1200),
      moderationStyle: normalizeText(governance.moderationStyle, 32),
      escalationPolicy: normalizeText(governance.escalationPolicy, 1200),
    },
    growthMetrics: {
      goal30d: normalizeText(growthMetrics.goal30d, 600),
      goal90d: normalizeText(growthMetrics.goal90d, 600),
      activationPlan: normalizeText(growthMetrics.activationPlan, 1400),
      qualitySignals: Array.isArray(growthMetrics.qualitySignals)
        ? growthMetrics.qualitySignals.map((x) => normalizeText(x, 64)).filter(Boolean).slice(0, 12)
        : [],
    },
    verification: {
      proofLinks: Array.isArray(verification.proofLinks)
        ? verification.proofLinks.map((x) => normalizeOptionalUrl(x)).filter(Boolean).slice(0, 8)
        : [],
      approvalJustification: normalizeText(verification.approvalJustification, 1600),
    },
  };
}

function ensureStepValid(step, payload) {
  const allowedStages = ['idea', 'early', 'growth', 'established', 'n_a'];
  const allowedModeration = ['strict', 'balanced', 'light'];
  const allowedCadence = ['daily', 'weekly', 'biweekly', 'monthly', 'custom'];
  const useType = payload?.purpose?.useType || '';
  if (!Number.isFinite(step) || step < 1 || step > 6) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  if (step === 1) {
    if (!['personal', 'business'].includes(useType)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  } else if (step === 2) {
    if (!payload.identity.fullName || !payload.identity.email || !payload.intent.purposeStatement) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.identity.email)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (!payload.portfolio.motivation) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  } else if (step === 3) {
    if (useType === 'business' && !payload.organizationProfile.orgName) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (useType === 'business' && !payload.organizationProfile.websiteUrl && !payload.organizationProfile.linkedinUrl) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (useType === 'business' && !payload.organizationProfile.orgStage) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (
      payload.organizationProfile.orgStage &&
      !allowedStages.includes(payload.organizationProfile.orgStage)
    ) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  } else if (step === 4) {
    if (!payload.intent.targetAudience || !payload.programPlan.cadence) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (useType === 'business' && !payload.growthMetrics.goal30d) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (!allowedCadence.includes(payload.programPlan.cadence)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  } else if (step === 5) {
    if (
      !Number.isFinite(payload.teamPlan.expectedAdminCount) ||
      payload.teamPlan.expectedAdminCount < 1 ||
      !payload.governance.moderationStyle
    ) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (useType === 'business' && !payload.governance.adminStructure) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
    if (!allowedModeration.includes(payload.governance.moderationStyle)) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  } else if (step === 6) {
    if (useType === 'business' && !payload.verification.approvalJustification) {
      const err = new Error('BAD_REQUEST');
      err.code = 'BAD_REQUEST';
      throw err;
    }
  }
}

function ensureFinalSubmitValid(payload) {
  for (const step of [1, 2, 3, 4, 5, 6]) {
    ensureStepValid(step, payload);
  }
}

function mapRow(row) {
  if (!row) return null;
  const payload = normalizeDraftPayload(parseJson(row.application_payload_json, {}));
  const timeline = Array.isArray(parseJson(row.status_timeline_json, []))
    ? parseJson(row.status_timeline_json, [])
    : [];
  const verificationCount = Array.isArray(payload.verification?.proofLinks) ? payload.verification.proofLinks.length : 0;
  const scorecard = {
    clarity:
      payload.intent?.purposeStatement && payload.intent?.targetAudience
        ? 2
        : payload.intent?.purposeStatement
        ? 1
        : 0,
    readiness:
      payload.programPlan?.launchPlan30d && payload.growthMetrics?.goal30d && payload.growthMetrics?.goal90d
        ? 2
        : payload.growthMetrics?.goal30d
        ? 1
        : 0,
    safety:
      payload.governance?.adminStructure && payload.governance?.escalationPolicy
        ? 2
        : payload.governance?.adminStructure
        ? 1
        : 0,
    evidence: verificationCount >= 2 ? 2 : verificationCount === 1 ? 1 : 0,
  };
  const reviewSummary = {
    useType: payload.purpose?.useType || null,
    circleType: payload.classification?.circleType || null,
    orgStage: payload.organizationProfile?.orgStage || null,
    moderationStyle: payload.governance?.moderationStyle || null,
    expectedAdminCount: payload.teamPlan?.expectedAdminCount || 1,
    monetizationIntent: (payload.monetization?.revenueModels || []).slice(0, 3),
    verificationProvided: verificationCount > 0,
  };
  return {
    id: String(row.id),
    userId: String(row.user_id),
    status: String(row.status || 'pending'),
    fullName: String(row.full_name || ''),
    email: String(row.email || ''),
    portfolioUrl: row.portfolio_url ? String(row.portfolio_url) : null,
    motivation: String(row.motivation || ''),
    experience: row.experience ? String(row.experience) : null,
    reviewNote: row.review_note ? String(row.review_note) : null,
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : null,
    reviewedAt: row.reviewed_at != null ? Number(row.reviewed_at) : null,
    onboardingStep: Math.max(1, Math.min(6, Number(row.onboarding_step || 1))),
    submittedAt: row.submitted_at != null ? Number(row.submitted_at) : null,
    payload,
    timeline,
    reviewSummary,
    scorecard,
    createdAt: Number(row.created_at || 0),
    updatedAt: Number(row.updated_at || 0),
  };
}

async function getMyApplication(userId) {
  const row = await one(
    `SELECT * FROM creator_studio_applications WHERE user_id = ? LIMIT 1`,
    [userId]
  );
  return mapRow(row);
}

async function deleteMyApplication(userId) {
  const row = await one(`SELECT id, status, created_at FROM creator_studio_applications WHERE user_id = ? LIMIT 1`, [userId]);
  if (!row) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  if (String(row.status) === 'approved') {
    const err = new Error('FORBIDDEN');
    err.code = 'FORBIDDEN';
    throw err;
  }
  const createdAt = Number(row.created_at || 0);
  const maxDeleteAt = createdAt + 6 * 60 * 60 * 1000;
  if (now() > maxDeleteAt) {
    const err = new Error('TOO_LATE');
    err.code = 'TOO_LATE';
    throw err;
  }
  await q(`DELETE FROM creator_studio_applications WHERE user_id = ?`, [userId]);
  return { ok: true };
}

async function saveDraft(userId, { step, payload = {} } = {}) {
  const safeStep = Math.max(1, Math.min(6, Number(step) || 1));
  const normalized = normalizeDraftPayload(payload);
  ensureStepValid(safeStep, normalized);

  const fullName = normalized.identity.fullName || 'Creator';
  const email = normalized.identity.email || 'unknown@circle.app';
  const motivation = normalized.portfolio.motivation || 'Draft';
  const experience = normalized.portfolio.experience || null;
  const portfolioUrl = normalized.portfolio.portfolioUrl || null;
  const branding = normalized.branding;
  const circlePlan = normalized.circlePlan;
  const teamPlan = normalized.teamPlan;
  const monetization = normalized.monetization;
  const scoreHint = (Array.isArray(normalized.verification.proofLinks) ? normalized.verification.proofLinks.length : 0)
    + (normalized.governance.adminStructure ? 1 : 0)
    + (normalized.intent.purposeStatement ? 1 : 0);

  const existing = await one(`SELECT id, status FROM creator_studio_applications WHERE user_id = ? LIMIT 1`, [userId]);
  const t = now();
  if (existing) {
    await q(
      `UPDATE creator_studio_applications
          SET status = CASE WHEN status = 'approved' THEN status ELSE 'pending' END,
              full_name = ?,
              email = ?,
              portfolio_url = ?,
              motivation = ?,
              experience = ?,
              onboarding_step = ?,
              application_payload_json = ?,
              branding_logo_url = ?,
              branding_banner_url = ?,
              pitch_deck_url = ?,
              planned_circle_name = ?,
              planned_circle_niche = ?,
              planned_member_range = ?,
              expected_admin_count = ?,
              revenue_models_json = ?,
              ad_revenue_preference = ?,
              circle_type = ?,
              org_stage = ?,
              moderation_style = ?,
              target_member_range = ?,
              verification_score_hint = ?,
              review_note = NULL,
              reviewed_by = NULL,
              reviewed_at = NULL,
              updated_at = ?
        WHERE user_id = ?`,
      [
        fullName,
        email,
        portfolioUrl,
        motivation,
        experience,
        safeStep,
        JSON.stringify(normalized),
        branding.logoUrl,
        branding.bannerUrl,
        branding.pitchDeckUrl,
        circlePlan.plannedCircleName,
        circlePlan.plannedCircleNiche,
        circlePlan.plannedMemberRange,
        teamPlan.expectedAdminCount,
        JSON.stringify(monetization.revenueModels),
        monetization.adRevenuePreference || null,
        normalized.classification.circleType || (normalized.purpose.useType === 'business' ? 'business' : normalized.purpose.useType === 'personal' ? 'personal' : null),
        normalized.organizationProfile.orgStage || null,
        normalized.governance.moderationStyle || null,
        normalized.circlePlan.plannedMemberRange || null,
        scoreHint,
        t,
        userId,
      ]
    );
  } else {
    await q(
      `INSERT INTO creator_studio_applications
         (id, user_id, status, full_name, email, portfolio_url, motivation, experience,
          onboarding_step, application_payload_json, branding_logo_url, branding_banner_url, pitch_deck_url,
          planned_circle_name, planned_circle_niche, planned_member_range, expected_admin_count,
          revenue_models_json, ad_revenue_preference, circle_type, org_stage, moderation_style, target_member_range,
          verification_score_hint, status_timeline_json, created_at, updated_at)
       VALUES (?, ?, 'pending', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        crypto.randomUUID(),
        userId,
        fullName,
        email,
        portfolioUrl,
        motivation,
        experience,
        safeStep,
        JSON.stringify(normalized),
        branding.logoUrl,
        branding.bannerUrl,
        branding.pitchDeckUrl,
        circlePlan.plannedCircleName,
        circlePlan.plannedCircleNiche,
        circlePlan.plannedMemberRange,
        teamPlan.expectedAdminCount,
        JSON.stringify(monetization.revenueModels),
        monetization.adRevenuePreference || null,
        normalized.classification.circleType || (normalized.purpose.useType === 'business' ? 'business' : normalized.purpose.useType === 'personal' ? 'personal' : null),
        normalized.organizationProfile.orgStage || null,
        normalized.governance.moderationStyle || null,
        normalized.circlePlan.plannedMemberRange || null,
        scoreHint,
        JSON.stringify([{ at: t, status: 'pending', action: 'created' }]),
        t,
        t,
      ]
    );
  }
  const row = await one(`SELECT * FROM creator_studio_applications WHERE user_id = ? LIMIT 1`, [userId]);
  return mapRow(row);
}

async function submitApplication(userId, payload = {}) {
  const merged = normalizeDraftPayload({
    identity: { fullName: payload.fullName, email: payload.email },
    portfolio: { portfolioUrl: payload.portfolioUrl, motivation: payload.motivation, experience: payload.experience },
  });
  await saveDraft(userId, { step: 2, payload: merged });
  return submitFinal(userId);
}

async function submitFinal(userId) {
  const existing = await one(`SELECT * FROM creator_studio_applications WHERE user_id = ? LIMIT 1`, [userId]);
  if (!existing) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const row = mapRow(existing);
  if (row.status === 'approved') {
    const err = new Error('ALREADY_APPROVED');
    err.code = 'ALREADY_APPROVED';
    throw err;
  }
  ensureFinalSubmitValid(row.payload);
  const t = now();
  const timeline = Array.isArray(row.timeline) ? row.timeline.slice(0, 40) : [];
  timeline.unshift({ at: t, status: 'pending', action: 'submitted' });
  await q(
    `UPDATE creator_studio_applications
        SET status = 'pending',
            onboarding_step = 6,
            submitted_at = ?,
            status_timeline_json = ?,
            updated_at = ?
      WHERE user_id = ?`,
    [t, JSON.stringify(timeline), t, userId]
  );
  return getMyApplication(userId);
}

async function getEligibility(userId) {
  const [user, app] = await Promise.all([
    one(`SELECT creator_verified FROM users WHERE id = ? LIMIT 1`, [userId]),
    getMyApplication(userId),
  ]);
  return {
    creatorVerified: Boolean(Number(user?.creator_verified || 0)),
    canOpenStudio: Boolean(Number(user?.creator_verified || 0)),
    application: app,
  };
}

async function getPortal(userId) {
  const eligibility = await getEligibility(userId);
  return {
    ...eligibility,
    portal: {
      status: eligibility.application?.status || 'not_started',
      onboardingStep: eligibility.application?.onboardingStep || 1,
      submittedAt: eligibility.application?.submittedAt || null,
      timeline: eligibility.application?.timeline || [],
      latestPayload: eligibility.application?.payload || normalizeDraftPayload({}),
      reviewNote: eligibility.application?.reviewNote || null,
    },
  };
}

async function listApplications({ status = '', limit = 80 } = {}) {
  const cap = Math.max(1, Math.min(Number(limit) || 80, 200));
  const safeStatus = ['pending', 'approved', 'rejected'].includes(String(status || '')) ? String(status) : '';
  const rows = await many(
    `SELECT a.*, u.display_name, u.circle_id, u.avatar_url
       FROM creator_studio_applications a
       JOIN users u ON u.id = a.user_id
      WHERE (? = '' OR a.status = ?)
      ORDER BY
        CASE a.status WHEN 'pending' THEN 0 WHEN 'rejected' THEN 1 ELSE 2 END ASC,
        a.updated_at DESC
      LIMIT ?`,
    [safeStatus, safeStatus, cap]
  );
  return rows.map((r) => ({
    ...mapRow(r),
    user: {
      displayName: String(r.display_name || 'Circle user'),
      circleId: r.circle_id ? String(r.circle_id) : null,
      avatarUrl: r.avatar_url ? String(r.avatar_url) : null,
    },
  }));
}

async function reviewApplication({ applicationId, actorUserId, status, reviewNote = '' }) {
  const safeStatus = status === 'approved' ? 'approved' : status === 'rejected' ? 'rejected' : null;
  if (!safeStatus) {
    const err = new Error('BAD_REQUEST');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const note = normalizeText(reviewNote, 1600) || null;
  const existing = await one(`SELECT id, user_id, status_timeline_json FROM creator_studio_applications WHERE id = ? LIMIT 1`, [applicationId]);
  if (!existing) {
    const err = new Error('NOT_FOUND');
    err.code = 'NOT_FOUND';
    throw err;
  }
  const t = now();
  const timeline = Array.isArray(parseJson(existing.status_timeline_json, []))
    ? parseJson(existing.status_timeline_json, [])
    : [];
  timeline.unshift({ at: t, status: safeStatus, action: 'reviewed', by: actorUserId });
  await q('BEGIN');
  try {
    await q(
      `UPDATE creator_studio_applications
          SET status = ?, review_note = ?, reviewed_by = ?, reviewed_at = ?, status_timeline_json = ?, updated_at = ?
        WHERE id = ?`,
      [safeStatus, note, actorUserId, t, JSON.stringify(timeline), t, applicationId]
    );
    await q(`UPDATE users SET creator_verified = ? WHERE id = ?`, [safeStatus === 'approved' ? 1 : 0, existing.user_id]);
    await q('COMMIT');
  } catch (e) {
    await q('ROLLBACK');
    throw e;
  }
  const row = await one(`SELECT * FROM creator_studio_applications WHERE id = ? LIMIT 1`, [applicationId]);
  return mapRow(row);
}

module.exports = {
  getMyApplication,
  submitApplication,
  saveDraft,
  submitFinal,
  getPortal,
  getEligibility,
  listApplications,
  reviewApplication,
  deleteMyApplication,
};
