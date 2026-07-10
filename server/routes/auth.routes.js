const express = require('express');
const authService = require('../authService');
const { requireAuth } = require('../authMiddleware');
const { hit, clientKey } = require('../rateLimit');
const { recordDeviceObservation } = require('../userTelemetryService');

function mapAuthError(res, err) {
  const c = err && err.code;
  const map = {
    BAD_DISPLAY_NAME: [400, 'bad_display_name'],
    BAD_EMAIL: [400, 'bad_email'],
    BAD_PASSWORD: [400, 'bad_password'],
    EMAIL_TAKEN: [409, 'email_taken'],
    BAD_DEVICE_FINGERPRINT: [400, 'bad_device_fingerprint'],
    DEVICE_ACCOUNT_LIMIT: [403, 'device_account_limit'],
    BAD_CREDENTIALS: [401, 'bad_credentials'],
    BAD_REFRESH: [401, 'bad_refresh'],
    BAD_TOKEN: [400, 'bad_token'],
    NOT_FOUND: [404, 'not_found'],
    ALREADY_VERIFIED: [400, 'already_verified'],
    CIRCLE_ID_EXHAUSTED: [503, 'circle_id_exhausted'],
    CONFIG: [500, 'server_misconfigured'],
    BAD_REQUEST: [400, 'bad_request'],
    QR_NOT_FOUND: [404, 'qr_not_found'],
    QR_EXPIRED: [410, 'qr_expired'],
    QR_USED: [409, 'qr_used'],
    NOT_PENDING_DELETION: [400, 'not_pending_deletion'],
    DELETION_EXPIRED: [410, 'deletion_expired'],
    ACCOUNT_PENDING_DELETION: [403, 'account_pending_deletion'],
  };
  const m = map[c];
  if (m) {
    return res.status(m[0]).json({ ok: false, error: m[1] });
  }
  console.error('[auth]', err);
  return res.status(500).json({ ok: false, error: 'server_error' });
}

function createAuthRouter() {
  const r = express.Router();

  r.post('/register', async (req, res) => {
    const lim = hit(`reg:${clientKey(req)}`, { windowMs: 60 * 60 * 1000, max: 15 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const out = await authService.register(req.body || {});
      return res.status(201).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/login', async (req, res) => {
    const lim = hit(`login:${clientKey(req)}`, { windowMs: 15 * 60 * 1000, max: 40 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const body = req.body || {};
      const emailOrCircleId = body.emailOrCircleId ?? body.email ?? body.circleId;
      const out = await authService.login({
        emailOrCircleId,
        password: body.password,
      });
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/restore-account', async (req, res) => {
    const lim = hit(`restore:${clientKey(req)}`, { windowMs: 15 * 60 * 1000, max: 20 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const body = req.body || {};
      const emailOrCircleId = body.emailOrCircleId ?? body.email ?? body.circleId;
      const out = await authService.restoreDeletedAccount({
        emailOrCircleId,
        password: body.password,
      });
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/refresh', async (req, res) => {
    try {
      const body = req.body || {};
      const refreshToken = body.refreshToken || body.refresh_token;
      const out = await authService.refresh(refreshToken);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/resend-verification', requireAuth(), async (req, res) => {
    try {
      await authService.resendVerification(req.circleUserId);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/complete-legacy', requireAuth(), async (req, res) => {
    try {
      const out = await authService.completeLegacyAccount(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/complete-onboarding', requireAuth(), async (req, res) => {
    try {
      await authService.completeOnboarding(req.circleUserId);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.put('/profile', requireAuth(), async (req, res) => {
    try {
      const out = await authService.updateProfile(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.get('/account-center', requireAuth(), async (req, res) => {
    try {
      const out = await authService.getAccountCenter(req.circleUserId);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.put('/account-center/profile', requireAuth(), async (req, res) => {
    try {
      const out = await authService.updateExtendedProfile(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.get('/account-center/saved-drops', requireAuth(), async (req, res) => {
    try {
      const items = await authService.getSavedDrops(req.circleUserId);
      return res.status(200).json({ ok: true, items });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.put('/account-center/privacy', requireAuth(), async (req, res) => {
    try {
      const out = await authService.updatePrivacy(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.put('/account-center/notifications', requireAuth(), async (req, res) => {
    try {
      const out = await authService.updateNotifications(req.circleUserId, req.body || {});
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.put('/account-center/email', requireAuth(), async (req, res) => {
    try {
      const out = await authService.changeEmail(req.circleUserId, req.body?.email);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.put('/account-center/password', requireAuth(), async (req, res) => {
    try {
      await authService.changePassword(
        req.circleUserId,
        req.body?.currentPassword,
        req.body?.nextPassword
      );
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.get('/account-center/sessions', requireAuth(), async (req, res) => {
    try {
      const sessions = await authService.listActiveSessions(req.circleUserId);
      return res.status(200).json({ ok: true, sessions });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.delete('/account-center/sessions/:sessionId', requireAuth(), async (req, res) => {
    try {
      const sid = String(req.params.sessionId || '').trim();
      await authService.revokeSession(req.circleUserId, sid);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/qr-login/create', requireAuth(), async (req, res) => {
    const lim = hit(`qr_create:${clientKey(req)}`, { windowMs: 5 * 60 * 1000, max: 20 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const out = await authService.createQrLoginChallenge(req.circleUserId);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/qr-login/redeem', async (req, res) => {
    const lim = hit(`qr_redeem:${clientKey(req)}`, { windowMs: 15 * 60 * 1000, max: 25 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const challengeId = req.body?.challengeId ?? req.body?.challenge_id;
      const out = await authService.redeemQrLoginChallenge(challengeId);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/qr-login/desktop/request', async (req, res) => {
    const lim = hit(`qr_desktop_req:${clientKey(req)}`, { windowMs: 5 * 60 * 1000, max: 30 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const out = await authService.createDesktopQrLoginPairing();
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/qr-login/desktop/approve', requireAuth(), async (req, res) => {
    const lim = hit(`qr_desktop_approve:${clientKey(req)}`, { windowMs: 5 * 60 * 1000, max: 40 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const challengeId = req.body?.challengeId ?? req.body?.challenge_id;
      const out = await authService.approveDesktopQrLoginPairing(challengeId, req.circleUserId);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/qr-login/desktop/poll', async (req, res) => {
    const lim = hit(`qr_desktop_poll:${clientKey(req)}`, { windowMs: 5 * 60 * 1000, max: 120 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const challengeId = req.body?.challengeId ?? req.body?.challenge_id;
      const out = await authService.pollDesktopQrLoginPairing(challengeId);
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/account-center/logout-all', requireAuth(), async (req, res) => {
    try {
      await authService.logoutAllSessions(req.circleUserId);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.delete('/account-center', requireAuth(), async (req, res) => {
    try {
      const confirm = String(req.body?.confirm || '')
        .trim()
        .toUpperCase();
      if (confirm !== 'DELETE') {
        return res.status(400).json({ ok: false, error: 'bad_request' });
      }
      await authService.deleteAccount(req.circleUserId);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/device-observation', requireAuth(), async (req, res) => {
    const uid = String(req.circleUserId || '').trim();
    const lim = hit(`devobs:${uid || clientKey(req)}`, { windowMs: 60 * 1000, max: 45 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const b = req.body || {};
      await recordDeviceObservation({
        userId: uid,
        clientPlatform: b.clientPlatform ?? b.client_platform,
        deviceClass: b.deviceClass ?? b.device_class,
        localeOrLang: b.localeOrLang ?? b.locale ?? b.locale_or_lang,
        countryHint: b.countryHint ?? b.country_hint,
        fingerprintRaw: b.fingerprintRaw ?? b.fingerprint ?? b.mobileFingerprint,
        appVersion: b.appVersion ?? b.app_version,
        meta: b.meta && typeof b.meta === 'object' ? b.meta : {},
      });
      return res.status(200).json({ ok: true });
    } catch (e) {
      console.error('[auth][device-observation]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
  });

  r.post('/forgot-password', async (req, res) => {
    const lim = hit(`forgot:${clientKey(req)}`, { windowMs: 60 * 60 * 1000, max: 5 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const body = req.body || {};
      const result = await authService.requestPasswordReset(body.email);
      return res.status(200).json({ ok: true, sent: result.sent });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.post('/reset-password', async (req, res) => {
    const lim = hit(`reset:${clientKey(req)}`, { windowMs: 15 * 60 * 1000, max: 10 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    try {
      const body = req.body || {};
      await authService.resetPassword(body.token, body.password);
      return res.status(200).json({ ok: true });
    } catch (e) {
      return mapAuthError(res, e);
    }
  });

  r.get('/verify-email', async (req, res) => {
    const token = typeof req.query.token === 'string' ? req.query.token : '';
    const okHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Verified</title>
<style>body{font-family:system-ui,sans-serif;background:#0f172a;color:#f8fafc;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
.card{background:#1e293b;padding:2rem 2.25rem;border-radius:16px;max-width:22rem;text-align:center;box-shadow:0 25px 50px rgba(0,0,0,.35)}
h1{font-size:1.35rem;margin:0 0 .5rem}p{opacity:.9;line-height:1.5;margin:0}</style></head><body><div class="card"><h1>You're verified</h1><p>Return to the Circle app and continue.</p></div></body></html>`;
    const badHtml = `<!DOCTYPE html><html lang="en"><head><meta charset="utf-8"/><meta name="viewport" content="width=device-width,initial-scale=1"/><title>Link expired</title>
<style>body{font-family:system-ui,sans-serif;background:#450a0a;color:#fecaca;display:flex;min-height:100vh;align-items:center;justify-content:center;margin:0}
.card{background:#7f1d1d;padding:2rem;border-radius:16px;max-width:22rem;text-align:center}</style></head><body><div class="card"><h1>Link invalid or expired</h1><p>Request a new email from Circle.</p></div></body></html>`;
    try {
      await authService.verifyEmail(token);
      return res.status(200).type('html').send(okHtml);
    } catch {
      return res.status(400).type('html').send(badHtml);
    }
  });

  return r;
}

module.exports = { createAuthRouter };
