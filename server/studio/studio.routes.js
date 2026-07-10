const express = require('express');
const studioService = require('./studioService');
const builderService = require('./builderService');
const componentSubmissionService = require('./componentSubmissionService');
const { listMarketplace, claimTask } = require('./marketplaceService');
const { generateComponentSubmissionSummary } = require('./studioAiService');
const { generateReviewReport } = require('./reviewEngine');
const { validateHook, compileChangesetHooks } = require('./hookCompiler');
const { listTrustedExtensions, listMergeQueue, getMergeJob } = require('./mergeService');
const { requireAuth, requireSuperAdmin } = require('../authMiddleware');
const adminService = require('../adminService');
const { hit, peek, clientKey } = require('../rateLimit');
const { STUDIO_AI_LIMIT, studioAiKey } = require('./studioAiLimits');
const { getServerEnv } = require('../envConfig');

function asyncRoute(handler) {
  return (req, res, next) => {
    Promise.resolve(handler(req, res, next)).catch(next);
  };
}

function mapSubmission(row) {
  if (!row) return null;
  const out = { ...row };
  if (out.changeset_json) {
    try {
      out.changeset = JSON.parse(out.changeset_json);
    } catch {
      out.changeset = null;
    }
    delete out.changeset_json;
  }
  return out;
}

function handleStudioError(res, e) {
  const code = e?.code || e?.message || 'server_error';
  const status =
    code === 'not_found' ? 404
      : code === 'unauthorized' ? 401
        : code === 'invalid_changeset' || code === 'invalid_snapshot' || code === 'invalid_component_submission' || code === 'not_editable' || code === 'already_submitted' || code === 'not_pending' || code === 'invalid_status'
          ? 400
          : code === 'sandbox_only' ? 403
            : 500;
  return res.status(status).json({
    ok: false,
    error: code,
    details: e?.details || undefined,
  });
}

function createStudioRouter() {
  const router = express.Router();

  router.use((req, res, next) => {
    const lim = hit(`studio:${clientKey(req)}`, { windowMs: 10_000, max: 80 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    return next();
  });

  router.get('/health', (_req, res) => {
    res.status(200).json({
      ok: true,
      service: 'circle-studio-api',
      phase: 3,
      features: ['devkit', 'preview', 'submit', 'hooks', 'ai', 'merge_queue', 'extensions', 'virtual_circle_builder', 'ai_workspace', 'marketplace', 'review_engine', 'component_system'],
      sandboxPort: 3010,
      portalPort: 5180,
      previewPort: 5181,
    });
  });

  router.get('/devkit/latest', asyncRoute(async (_req, res) => {
    const devkit = await studioService.getDevkitLatest();
    res.status(200).json({ ok: true, devkit });
  }));

  router.get('/devkit/manifest', asyncRoute(async (_req, res) => {
    const manifest = await studioService.getDevkitManifest();
    res.status(200).json({ ok: true, manifest });
  }));

  router.get('/devkit/bundle', asyncRoute(async (req, res) => {
    const since = String(req.query.since || '');
    const bundle = await studioService.getDevkitBundle(since);
    res.status(200).json({ ok: true, bundle });
  }));

  router.post('/sandbox/reseed', asyncRoute(async (_req, res) => {
    const result = await studioService.reseedSandboxData();
    res.status(200).json({ ok: true, ...result });
  }));

  router.get('/submissions/mine', requireAuth(), asyncRoute(async (req, res) => {
    const items = await studioService.listSubmissionsForUser(req.circleUserId);
    res.status(200).json({ ok: true, items });
  }));

  router.get('/submissions/:id', requireAuth(), asyncRoute(async (req, res) => {
    const row = await studioService.getSubmissionForUser(req.circleUserId, req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, submission: mapSubmission(row) });
  }));

  router.post('/submissions', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const { title, summary, changeset } = req.body || {};
      const row = await studioService.createSubmissionDraft(req.circleUserId, { title, summary, changeset });
      res.status(201).json({ ok: true, submission: mapSubmission(row) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.put('/submissions/:id', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const { title, summary, changeset } = req.body || {};
      const row = await studioService.updateSubmissionDraft(req.circleUserId, req.params.id, {
        title,
        summary,
        changeset,
      });
      res.status(200).json({ ok: true, submission: mapSubmission(row) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/submissions/:id/submit', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const row = await studioService.submitForReview(req.circleUserId, req.params.id);
      res.status(200).json({ ok: true, submission: mapSubmission(row) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.get('/admin/submissions', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const raw = String(req.query.status || 'pending');
    const status = raw === 'all' ? '' : raw;
    const items = await studioService.listSubmissionsForReview({ status, limit: 120 });
    res.status(200).json({ ok: true, items });
  }));

  router.get('/admin/submissions/:id', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const row = await studioService.getSubmissionForReview(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, submission: mapSubmission(row) });
  }));

  router.post('/admin/submissions/:id/approve', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const { reviewNote } = req.body || {};
      const result = await studioService.reviewSubmission({
        submissionId: req.params.id,
        actorUserId: req.circleUserId,
        status: 'approved',
        reviewNote,
      });
      res.status(200).json({ ok: true, ...result, submission: mapSubmission(result.submission) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/admin/submissions/:id/reject', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const { reviewNote } = req.body || {};
      const result = await studioService.reviewSubmission({
        submissionId: req.params.id,
        actorUserId: req.circleUserId,
        status: 'rejected',
        reviewNote,
      });
      res.status(200).json({ ok: true, ...result, submission: mapSubmission(result.submission) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.get('/admin/me', requireAuth(), asyncRoute(async (req, res) => {
    const isSuperAdmin = await adminService.isSuperAdminUser(req.circleUserId);
    res.status(200).json({ ok: true, userId: req.circleUserId, isSuperAdmin });
  }));

  router.get('/profile/me', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const profile = await studioService.getContributorProfile(req.circleUserId);
      res.status(200).json({ ok: true, profile });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/hooks/validate', asyncRoute(async (req, res) => {
    const hook = req.body?.hook;
    const pathHint = String(req.body?.path || '');
    const result = validateHook(hook, pathHint);
    res.status(200).json({ ok: true, ...result });
  }));

  router.post('/hooks/compile-preview', asyncRoute(async (req, res) => {
    const changeset = req.body?.changeset;
    const result = compileChangesetHooks(changeset || { files: [] });
    res.status(200).json({ ok: true, ...result });
  }));

  router.get('/extensions', asyncRoute(async (_req, res) => {
    res.status(200).json({ ok: true, items: listTrustedExtensions() });
  }));

  router.get('/ai/usage', requireAuth(), asyncRoute(async (req, res) => {
    const stats = peek(studioAiKey(req.circleUserId), STUDIO_AI_LIMIT);
    const env = getServerEnv();
    const hasDeepSeek = Boolean(String(env.deepseek?.apiKey || '').trim());
    const hasGemini = Boolean(String(env.gemini?.apiKey || '').trim());
    const engine = hasDeepSeek ? 'deepseek' : hasGemini ? 'gemini' : 'offline';
    res.status(200).json({
      ok: true,
      provider: 'circle',
      engine,
      model: hasDeepSeek ? (env.deepseek.companionModel || 'deepseek-chat') : null,
      active: hasDeepSeek || hasGemini,
      used: stats.used,
      limit: stats.limit,
      remaining: stats.remaining,
      resetAt: stats.resetAt,
      windowMs: STUDIO_AI_LIMIT.windowMs,
    });
  }));

  router.get('/merge-queue', requireAuth(), requireSuperAdmin(), asyncRoute(async (_req, res) => {
    const items = await listMergeQueue(80);
    res.status(200).json({ ok: true, items });
  }));

  router.get('/merge-queue/:id', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const row = await getMergeJob(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, job: row });
  }));

  function mapProposal(row) {
    if (!row) return null;
    const out = { ...row };
    if (out.snapshot_json) {
      try {
        out.snapshot = JSON.parse(out.snapshot_json);
      } catch {
        out.snapshot = null;
      }
      delete out.snapshot_json;
    }
    return out;
  }

  router.get('/marketplace', asyncRoute(async (_req, res) => {
    res.status(200).json({ ok: true, items: listMarketplace() });
  }));

  router.post('/marketplace/:id/claim', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const result = claimTask(req.params.id, req.circleUserId);
      res.status(200).json({ ok: true, ...result });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/review/preview', asyncRoute(async (req, res) => {
    const snapshot = req.body?.snapshot;
    const report = generateReviewReport(snapshot);
    res.status(200).json({ ok: true, report });
  }));

  router.get('/builder/workspace', requireAuth(), asyncRoute(async (req, res) => {
    const ws = await builderService.getOrCreateWorkspace(req.circleUserId);
    res.status(200).json({ ok: true, workspace: ws });
  }));

  router.put('/builder/workspace/:id', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const { name } = req.body || {};
      const ws = await builderService.updateWorkspace(req.circleUserId, req.params.id, { name });
      res.status(200).json({ ok: true, workspace: ws });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.get('/builder/proposals/mine', requireAuth(), asyncRoute(async (req, res) => {
    const items = await builderService.listProposalsForUser(req.circleUserId);
    res.status(200).json({ ok: true, items });
  }));

  router.get('/builder/proposals/:id', requireAuth(), asyncRoute(async (req, res) => {
    const row = await builderService.getProposalForUser(req.circleUserId, req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, proposal: row });
  }));

  router.post('/builder/proposals', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const { title, summary, snapshot, workspaceId } = req.body || {};
      const row = await builderService.createProposalDraft(req.circleUserId, {
        title,
        summary,
        snapshot,
        workspaceId,
      });
      res.status(201).json({ ok: true, proposal: row });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.put('/builder/proposals/:id', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const { title, summary, snapshot } = req.body || {};
      const row = await builderService.updateProposalDraft(req.circleUserId, req.params.id, {
        title,
        summary,
        snapshot,
      });
      res.status(200).json({ ok: true, proposal: row });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/builder/proposals/:id/submit', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const row = await builderService.submitProposal(req.circleUserId, req.params.id);
      res.status(200).json({ ok: true, proposal: row });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.get('/admin/proposals', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const raw = String(req.query.status || 'submitted');
    const status = raw === 'all' ? '' : raw;
    const items = await builderService.listProposalsForReview({ status, limit: 120 });
    res.status(200).json({ ok: true, items });
  }));

  router.get('/admin/proposals/:id', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const row = await builderService.getProposalForReview(req.params.id);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, proposal: mapProposal(row) });
  }));

  router.post('/admin/proposals/:id/approve', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const { reviewNote } = req.body || {};
      const result = await builderService.reviewProposal({
        proposalId: req.params.id,
        actorUserId: req.circleUserId,
        status: 'approved',
        reviewNote,
      });
      res.status(200).json({ ok: true, ...result, proposal: mapProposal(result.proposal) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/admin/proposals/:id/reject', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const { reviewNote } = req.body || {};
      const result = await builderService.reviewProposal({
        proposalId: req.params.id,
        actorUserId: req.circleUserId,
        status: 'rejected',
        reviewNote,
      });
      res.status(200).json({ ok: true, ...result, proposal: mapProposal(result.proposal) });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.get('/components/submissions/mine', requireAuth(), asyncRoute(async (req, res) => {
    const items = await componentSubmissionService.listComponentSubmissionsForUser(req.circleUserId);
    res.status(200).json({ ok: true, items });
  }));

  router.post('/components/submissions', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const submission = await componentSubmissionService.createComponentSubmission(req.circleUserId, req.body || {});
      res.status(201).json({ ok: true, submission });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/components/submissions/:id/submit', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const submission = await componentSubmissionService.submitComponentSubmission(req.circleUserId, req.params.id);
      res.status(200).json({ ok: true, submission });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/components/submissions/quick', requireAuth(), asyncRoute(async (req, res) => {
    try {
      const body = req.body || {};
      const aiSummary = await generateComponentSubmissionSummary({
        componentId: body.componentId,
        section: body.section,
        changeSummary: body.changeSummary,
        diff: body.diff,
      });
      const submission = await componentSubmissionService.quickSubmitComponentSubmission(
        req.circleUserId,
        body,
        { aiSummary }
      );
      res.status(201).json({ ok: true, submission, aiSummary });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.get('/admin/component-submissions', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const raw = String(req.query.status || 'submitted');
    const status = raw === 'all' ? '' : raw;
    const items = await componentSubmissionService.listComponentSubmissionsForReview({ status, limit: 120 });
    res.status(200).json({ ok: true, items });
  }));

  router.get('/admin/component-submissions/:id', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    const submission = await componentSubmissionService.getComponentSubmissionForReview(req.params.id);
    if (!submission) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({ ok: true, submission });
  }));

  router.post('/admin/component-submissions/:id/approve', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const { reviewNote } = req.body || {};
      const result = await componentSubmissionService.reviewComponentSubmission({
        submissionId: req.params.id,
        actorUserId: req.circleUserId,
        status: 'approved',
        reviewNote,
      });
      res.status(200).json({ ok: true, ...result });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  router.post('/admin/component-submissions/:id/reject', requireAuth(), requireSuperAdmin(), asyncRoute(async (req, res) => {
    try {
      const { reviewNote } = req.body || {};
      const result = await componentSubmissionService.reviewComponentSubmission({
        submissionId: req.params.id,
        actorUserId: req.circleUserId,
        status: 'rejected',
        reviewNote,
      });
      res.status(200).json({ ok: true, ...result });
    } catch (e) {
      return handleStudioError(res, e);
    }
  }));

  return router;
}

module.exports = { createStudioRouter };
