const { requireAuth } = require('../authMiddleware');
const { getServerEnv } = require('../envConfig');
const { hit } = require('../rateLimit');
const { one, many, q } = require('../db');
const circleSpaceService = require('../circleSpaceService');
const voiceRoomClipService = require('../voiceRoomClipService');
const voiceTranscriptionService = require('../voiceTranscriptionService');
const dmP2pCallService = require('../dmP2pCallService');
const userCallPrefsService = require('../userCallPrefsService');
const callHistoryService = require('../callHistoryService');
const notificationService = require('../notificationService');
const { emitVoiceHostModeration } = require('../voiceSignalingService');
const r2 = require('../r2Presign');

function mountVoiceRoutes(app, deps) {
  const { PORT, getCircleSocketIo, emitProfileCircleStatsUpdate, readPublicHomepageConfig } = deps;

app.get('/api/voice-rooms/live', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const windowMs = Number(req.query.windowMs) || 2 * 60 * 60 * 1000;
    const rooms = await circleSpaceService.listLiveVoiceRooms(req.circleUserId, {
      limit,
      windowMs,
    });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[voice rooms live]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/active', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const rooms = await circleSpaceService.listActiveVoiceRooms(req.circleUserId, { limit });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[voice rooms active]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/start', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circleId = typeof body.circleId === 'string' ? body.circleId : 'main';
    const room = await circleSpaceService.startVoiceRoom(req.circleUserId, circleId, 'voice');
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[voice rooms start]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice/rooms', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const room = await circleSpaceService.createVoiceRoomDetailed(req.circleUserId, body);
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[voice rooms create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice/rooms/discover', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const language = typeof req.query.language === 'string' ? req.query.language : undefined;
    const kind = typeof req.query.kind === 'string' ? req.query.kind : undefined;
    const rooms = await circleSpaceService.discoverVoiceRooms(req.circleUserId, { limit, language, kind });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[voice rooms discover]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice/rooms/invite/:token', requireAuth(), async (req, res) => {
  try {
    const row = await circleSpaceService.getVoiceRoomByInviteToken(req.params.token);
    if (!row) return res.status(404).json({ ok: false, error: 'not_found' });
    res.status(200).json({
      ok: true,
      room: {
        roomId: row.id,
        circleId: row.circle_id,
        title: row.title,
        kind: row.kind || 'voice',
        hostUserId: row.host_user_id,
      },
    });
  } catch (e) {
    console.error('[voice invite lookup]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice/rooms/:roomId/mod', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const action = typeof body.action === 'string' ? body.action : '';
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : '';
    const out = await circleSpaceService.moderateVoiceRoom(
      req.circleUserId,
      req.params.roomId,
      action,
      targetUserId
    );
    emitVoiceHostModeration({
      roomId: req.params.roomId,
      action,
      targetUserId,
      actorUserId: req.circleUserId,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[voice mod]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/calls/history', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 50;
    const items = await callHistoryService.listCallHistory(req.circleUserId, { limit });
    res.status(200).json({ ok: true, items });
  } catch (e) {
    console.error('[call history]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/video-rooms/active', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 20;
    const rooms = await circleSpaceService.listActiveVoiceRooms(req.circleUserId, { limit, kind: 'video' });
    res.status(200).json({ ok: true, rooms });
  } catch (e) {
    console.error('[video rooms active]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/start', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const circleId = typeof body.circleId === 'string' ? body.circleId : 'main';
    const room = await circleSpaceService.startVoiceRoom(req.circleUserId, circleId, 'video');
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    console.error('[video rooms start]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/:roomId/join', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.joinVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    console.error('[video rooms join]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/video-rooms/:roomId/leave', requireAuth(), async (req, res) => {
  try {
    await circleSpaceService.leaveVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[video rooms leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/video-rooms/:roomId/participants', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.listVoiceRoomParticipants(req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[video rooms participants]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/join', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.joinVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'NOT_MEMBER') return res.status(403).json({ ok: false, error: 'not_member' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    console.error('[voice rooms join]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/leave', requireAuth(), async (req, res) => {
  try {
    await circleSpaceService.leaveVoiceRoom(req.circleUserId, req.params.roomId);
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[voice rooms leave]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/:roomId/participants', requireAuth(), async (req, res) => {
  try {
    const out = await circleSpaceService.listVoiceRoomParticipants(req.params.roomId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[voice rooms participants]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/host-actions', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const action = typeof body.action === 'string' ? body.action : '';
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : '';
    const out = await circleSpaceService.moderateVoiceRoom(req.circleUserId, req.params.roomId, action, targetUserId);
    emitVoiceHostModeration({
      roomId: out.roomId,
      action: out.action,
      actorUserId: req.circleUserId,
      targetUserId: out.targetUserId,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[voice rooms host actions]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/:roomId/clips', requireAuth(), async (req, res) => {
  try {
    const clips = await voiceRoomClipService.listVoiceRoomClips({
      roomId: req.params.roomId,
      userId: req.circleUserId,
    });
    res.status(200).json({ ok: true, clips });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[voice room clips list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/:roomId/clips', requireAuth(), async (req, res) => {
  const body = req.body || {};
  const rl = hit(`voice-room-clip:${req.circleUserId}`, { windowMs: 60_000, max: 20 });
  if (!rl.ok) return res.status(429).json({ ok: false, error: 'rate_limited' });
  try {
    const clip = await voiceRoomClipService.createVoiceRoomClip({
      roomId: req.params.roomId,
      userId: req.circleUserId,
      mediaUrl: body.mediaUrl,
      mimeType: body.mimeType,
      durationMs: body.durationMs,
      title: body.title,
      clipStartMs: body.clipStartMs,
      clipEndMs: body.clipEndMs,
      autoTranscribe: body.autoTranscribe !== false,
    });
    res.status(201).json({ ok: true, clip });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[voice room clip create]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/voice-rooms/:roomId/clips/:clipId', requireAuth(), async (req, res) => {
  try {
    const clip = await voiceRoomClipService.getVoiceRoomClip({
      clipId: req.params.clipId,
      userId: req.circleUserId,
    });
    res.status(200).json({ ok: true, clip });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[voice room clip get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post(
  '/api/voice-rooms/:roomId/clips/:clipId/voice-transcription/process',
  requireAuth(),
  async (req, res) => {
    const body = req.body || {};
    const rl = hit(`voice-room-clip-tx:${req.circleUserId}`, { windowMs: 60_000, max: 24 });
    if (!rl.ok) return res.status(429).json({ ok: false, error: 'rate_limited' });
    try {
      if (body.async !== false) {
        voiceRoomClipService.scheduleClipTranscription({
          clipId: req.params.clipId,
          userId: req.circleUserId,
        });
        const clip = await voiceRoomClipService.getVoiceRoomClip({
          clipId: req.params.clipId,
          userId: req.circleUserId,
        });
        return res.status(202).json({
          ok: true,
          accepted: true,
          meta: clip.voiceTranscriptMeta || { status: 'queued', stage: 'queued' },
        });
      }
      const meta = await voiceRoomClipService.processClipTranscription({
        clipId: req.params.clipId,
        userId: req.circleUserId,
        clientTranscript: body.clientTranscript,
        enhance: body.enhance,
        targetLang: body.targetLang,
        summarize: Boolean(body.summarize),
      });
      const clip = await voiceRoomClipService.getVoiceRoomClip({
        clipId: req.params.clipId,
        userId: req.circleUserId,
      });
      res.status(200).json({ ok: true, meta, clip });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
      if (e.code === 'GEMINI_DISABLED') {
        return res.status(503).json({ ok: false, error: 'transcription_not_configured' });
      }
      console.error('[voice room clip transcription]', e);
      res.status(502).json({ ok: false, error: 'transcription_failed' });
    }
  }
);

app.post(
  '/api/voice-rooms/:roomId/clips/:clipId/voice-transcription/translate',
  requireAuth(),
  async (req, res) => {
    const targetLang = String((req.body || {}).targetLang ?? '').trim();
    if (!targetLang) return res.status(400).json({ ok: false, error: 'bad_request' });
    try {
      const meta = await voiceRoomClipService.translateClipTranscript({
        clipId: req.params.clipId,
        userId: req.circleUserId,
        targetLang,
      });
      res.status(200).json({ ok: true, meta });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
      console.error('[voice room clip translate]', e);
      res.status(502).json({ ok: false, error: 'translate_failed' });
    }
  }
);

app.delete(
  '/api/voice-rooms/:roomId/clips/:clipId/voice-transcription',
  requireAuth(),
  async (req, res) => {
    try {
      await voiceRoomClipService.deleteClipTranscript({
        clipId: req.params.clipId,
        userId: req.circleUserId,
      });
      res.status(200).json({ ok: true });
    } catch (e) {
      if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
      if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
      res.status(500).json({ ok: false, error: 'server_error' });
    }
  }
);

app.post('/api/video-rooms/:roomId/host-actions', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const action = typeof body.action === 'string' ? body.action : '';
    const targetUserId = typeof body.targetUserId === 'string' ? body.targetUserId : '';
    const out = await circleSpaceService.moderateVoiceRoom(req.circleUserId, req.params.roomId, action, targetUserId);
    emitVoiceHostModeration({
      roomId: out.roomId,
      action: out.action,
      actorUserId: req.circleUserId,
      targetUserId: out.targetUserId,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    if (e.code === 'BAD_ROOM') return res.status(400).json({ ok: false, error: 'bad_room' });
    if (e.code === 'BAD_REQUEST') return res.status(400).json({ ok: false, error: 'bad_request' });
    console.error('[video rooms host actions]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

function buildWebRtcIceServers() {
  const raw = process.env.WEBRTC_ICE_SERVERS_JSON;
  if (typeof raw === 'string' && raw.trim()) {
    try {
      const j = JSON.parse(raw);
      if (Array.isArray(j) && j.length) return j;
    } catch {
      /* ignore bad JSON */
    }
  }
  const turnUrl = typeof process.env.WEBRTC_TURN_URL === 'string' ? process.env.WEBRTC_TURN_URL.trim() : '';
  const turnUser = typeof process.env.WEBRTC_TURN_USERNAME === 'string' ? process.env.WEBRTC_TURN_USERNAME.trim() : '';
  const turnCred = typeof process.env.WEBRTC_TURN_CREDENTIAL === 'string' ? process.env.WEBRTC_TURN_CREDENTIAL.trim() : '';
  const out = [{ urls: 'stun:stun.l.google.com:19302' }];
  if (turnUrl && turnUser) {
    out.push({
      urls: turnUrl,
      username: turnUser,
      credential: turnCred || undefined,
    });
  }
  return out;
}

app.get('/api/webrtc/ice', requireAuth(), async (_req, res) => {
  try {
    res.status(200).json({ ok: true, iceServers: buildWebRtcIceServers() });
  } catch (e) {
    console.error('[webrtc ice]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.get('/api/me/call-prefs', requireAuth(), async (req, res) => {
  try {
    const p = await userCallPrefsService.getUserCallPrefs(req.circleUserId);
    res.status(200).json({ ok: true, prefs: userCallPrefsService.toApi(p) });
  } catch (e) {
    console.error('[call-prefs get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.patch('/api/me/call-prefs', requireAuth(), async (req, res) => {
  try {
    const prefs = await userCallPrefsService.patchUserCallPrefs(req.circleUserId, req.body || {});
    res.status(200).json({ ok: true, prefs });
  } catch (e) {
    console.error('[call-prefs patch]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/start', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.startCall(req.circleUserId, {
      chatId: req.body?.chatId,
      kind: req.body?.kind,
      callerDisplayName: req.body?.callerDisplayName,
    });
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({
        ok: false,
        error: out.error || 'error',
        ...(typeof out.retryAfterMs === 'number' ? { retryAfterMs: out.retryAfterMs } : {}),
      });
    }
    res.status(200).json({
      ok: true,
      callId: out.callId,
      signalingRoomId: out.signalingRoomId,
      calleeUserId: out.calleeUserId,
    });
  } catch (e) {
    console.error('[dm-calls start]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/accept', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.acceptCall(req.circleUserId, req.params.callId);
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true, signalingRoomId: out.signalingRoomId });
  } catch (e) {
    console.error('[dm-calls accept]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/decline', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.declineCall(req.circleUserId, req.params.callId);
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[dm-calls decline]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/cancel', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.cancelCall(req.circleUserId, req.params.callId);
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[dm-calls cancel]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/dm-calls/:callId/end', requireAuth(), async (req, res) => {
  try {
    const out = await dmP2pCallService.endCall(req.circleUserId, req.params.callId, req.body || {});
    const status = out.status || 200;
    if (!out.ok) {
      return res.status(status).json({ ok: false, error: out.error || 'error' });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[dm-calls end]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice/dm/ring', requireAuth(), async (req, res) => {
  try {
    const lim = hit(`dm_voice_ring:${req.circleUserId}`, { max: 40, windowMs: 60_000 });
    if (!lim.ok) {
      return res.status(429).json({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
    }
    const peerUserId = typeof req.body?.peerUserId === 'string' ? req.body.peerUserId.trim() : '';
    const meetingId = typeof req.body?.meetingId === 'string' ? req.body.meetingId.trim() : '';
    const callerDisplayName =
      typeof req.body?.callerDisplayName === 'string' ? req.body.callerDisplayName.trim().slice(0, 80) : '';
    if (!peerUserId.trim() || !meetingId.trim()) {
      return res.status(400).json({ ok: false, error: 'bad_payload' });
    }
    if (peerUserId === req.circleUserId) {
      return res.status(400).json({ ok: false, error: 'cannot_ring_self' });
    }
    if (!getCircleSocketIo()) {
      return res.status(503).json({ ok: false, error: 'socket_unavailable' });
    }
    getCircleSocketIo().to(`user:${peerUserId}`).emit('dm_voice_invite', {
      meetingId,
      callerUserId: req.circleUserId,
      callerDisplayName: callerDisplayName || 'Someone',
    });
    void webPushService
      .sendWebPushToUser(peerUserId, {
        title: callerDisplayName || 'Incoming call',
        body: 'Tap to answer',
        category: 'call',
        meetingId,
        callerUserId: req.circleUserId,
      })
      .catch((e) => console.warn('[web-push] dm ring', e));
    void callHistoryService
      .recordCallHistory({
        userId: peerUserId,
        kind: 'voice',
        meetingId,
        peerUserId: req.circleUserId,
        outcome: 'missed',
        startedAt: Date.now(),
      })
      .catch(() => {});
    return res.json({ ok: true });
  } catch (e) {
    console.error('[voice dm ring]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

app.post('/api/voice-rooms/test/ensure', requireAuth(), async (req, res) => {
  try {
    const room = await circleSpaceService.ensureAiCircleTestRoom(req.circleUserId);
    res.status(200).json({ ok: true, room });
  } catch (e) {
    if (e.code === 'NOT_FOUND') return res.status(404).json({ ok: false, error: 'not_found' });
    console.error('[voice rooms test ensure]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

}

module.exports = { mountVoiceRoutes };
