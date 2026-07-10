const { Server } = require('socket.io');
const authService = require('../authService');
const messageService = require('../messageService');
const { hit } = require('../rateLimit');
const aiCompanionGeminiService = require('../aiCompanionGeminiService');
const aiSupportAssistantService = require('../aiSupportAssistantService');
const dmP2pCallService = require('../dmP2pCallService');
const { setupVoiceSignaling } = require('../voiceSignalingService');

/**
 * Attach Circle chat + app Socket.IO handlers.
 * @returns {import('socket.io').Server}
 */
function setupCircleSocket(httpServer, deps) {
  const { isAllowedOrigin, getCircleSocketIoRef } = deps;
  const io = new Server(httpServer, {
    cors: {
      origin: (origin, cb) => {
        if (isAllowedOrigin(origin)) return cb(null, true);
        return cb(new Error('cors_blocked'));
      },
      methods: ['GET', 'POST'],
      credentials: true,
    },
    maxHttpBufferSize: 1e6,
  });

  const circleSocketIoRef = getCircleSocketIoRef();
  circleSocketIoRef.current = io;
  dmP2pCallService.bindSocketIo(() => circleSocketIoRef.current);
  setupVoiceSignaling(io);

function circleLiveRoom(circleId) {
  return `circle_live:${String(circleId || '').trim()}`;
}

function safePreviewCircleId(raw) {
  const s = String(raw || '').trim();
  if (!s || s.length > 48) return null;
  if (!/^[a-zA-Z0-9_-]+$/.test(s)) return null;
  return s;
}

/** Broadcast discover-tab live stats to everyone watching this circle preview room. */
function emitCircleLiveUpdate(circleIdRaw, extra = {}) {
  const ioRef = io;
  if (!ioRef) return;
  const id = safePreviewCircleId(circleIdRaw);
  if (!id) return;
  const room = circleLiveRoom(id);
  const viewers = ioRef.sockets.adapter.rooms.get(room)?.size ?? 0;
  ioRef.to(room).emit('circle_live_update', {
    circleId: id,
    previewViewers: viewers,
    ts: Date.now(),
    ...extra,
  });
}

io.on('connection', (socket) => {
  console.log(`[circle] client connected: ${socket.id}`);

  socket.on('identify', async (payload) => {
    if (payload == null || typeof payload !== 'object') {
      socket.emit('identify_error', { ok: false, error: 'bad_payload' });
      return;
    }
    const userId = typeof payload.userId === 'string' ? payload.userId.trim() : '';
    const chatId = typeof payload.chatId === 'string' ? payload.chatId.trim() : '';
    if (userId.length < 8 || !chatId) {
      socket.emit('identify_error', { ok: false, error: 'missing_ids' });
      return;
    }
    try {
      if (!(await messageService.isMember(userId, chatId))) {
        socket.emit('identify_error', { ok: false, error: 'not_member' });
        return;
      }
    } catch (e) {
      console.error('[socket identify]', e);
      socket.emit('identify_error', { ok: false, error: 'server_error' });
      return;
    }
    const prev = socket.data.chatId;
    if (prev && prev !== chatId) {
      socket.leave(`chat:${prev}`);
    }
    socket.join(`chat:${chatId}`);
    socket.data.userId = userId;
    socket.data.chatId = chatId;
    socket.emit('identified', { ok: true, chatId });
    console.log(`[circle] ${socket.id} joined chat:${chatId}`);
  });

  socket.on('chat_typing', (payload) => {
    const roomChatId = socket.data.chatId;
    const fromUserId = socket.data.userId;
    if (!roomChatId || !fromUserId) return;
    if (payload == null || typeof payload !== 'object') return;
    const pChat = typeof payload.chatId === 'string' ? payload.chatId.trim() : '';
    if (pChat !== roomChatId) return;
    const typing = Boolean(payload.typing);
    socket.to(`chat:${roomChatId}`).emit('peer_typing', {
      chatId: roomChatId,
      userId: fromUserId,
      typing,
    });
  });

  /**
   * Authenticated streaming AI (support + companion). Same backends as HTTP `/api/ai-companion/gemini-stream`
   * but pushes deltas over the socket so proxies cannot buffer SSE.
   */
  socket.on('circle_ai_stream', async (payload, ack) => {
    const rid = typeof payload?.rid === 'string' ? payload.rid.trim().slice(0, 80) : '';
    const tok = typeof payload?.accessToken === 'string' ? payload.accessToken.trim() : '';
    if (!rid || !tok) {
      ack?.({ ok: false, error: 'bad_request' });
      return;
    }
    let userId = null;
    try {
      userId = authService.verifyAccessToken(tok);
    } catch {
      ack?.({ ok: false, error: 'unauthorized' });
      return;
    }
    const rl = hit(`ai-companion-gemini:${userId}`, { windowMs: 60_000, max: 24 });
    if (!rl.ok) {
      ack?.({ ok: false, error: 'rate_limited' });
      return;
    }
    const intent = payload?.intent === 'support' ? 'support' : 'companion';
    const body = {
      history: payload?.history,
      message: payload?.message,
      imageMimeType: payload?.imageMimeType,
      imageBase64: payload?.imageBase64,
    };
    const imgLen = String(body.imageBase64 || '').length;
    if (imgLen > 900_000) {
      ack?.({ ok: false, error: 'payload_too_large' });
      return;
    }
    ack?.({ ok: true, rid });
    const emitErr = (error, reason = '') => {
      socket.emit('circle_ai_stream_error', { rid, error, reason: String(reason || '').slice(0, 400) });
    };
    try {
      const onDelta = (text) => {
        socket.emit('circle_ai_stream_delta', { rid, reply: text });
      };
      let full = '';
      if (intent === 'support') {
        full = await aiSupportAssistantService.supportAssistantRespondStream(userId, body, onDelta);
      } else {
        full = await aiCompanionGeminiService.companionAiRespondStream(
          {
            history: body.history,
            message: body.message,
            imageMimeType: body.imageMimeType,
            imageBase64: body.imageBase64,
            intent: 'companion',
          },
          onDelta,
          {}
        );
      }
      socket.emit('circle_ai_stream_done', { rid, reply: full });
    } catch (e) {
      if (e && e.code === 'AI_SUPPORT_NOT_CONFIGURED') {
        emitErr('ai_support_not_configured', e instanceof Error ? e.message : '');
        return;
      }
      if (e && e.code === 'AI_SUPPORT_PHOTO_DISABLED') {
        emitErr('ai_support_photo_disabled', e instanceof Error ? e.message : '');
        return;
      }
      if (e && e.code === 'GEMINI_DISABLED') {
        emitErr('gemini_not_configured');
        return;
      }
      if (e && e.code === 'BAD_REQUEST') {
        emitErr('bad_request');
        return;
      }
      console.warn('[socket circle_ai_stream]', e?.message || e);
      emitErr('gemini_failed', e instanceof Error ? e.message : 'upstream_error');
    }
  });

  socket.on('identify_app', (payload, ack) => {
    try {
      const tok =
        typeof payload?.accessToken === 'string'
          ? payload.accessToken.trim()
          : typeof payload?.token === 'string'
            ? payload.token.trim()
            : '';
      const uidFromPayload =
        typeof payload?.userId === 'string' ? payload.userId.trim() : '';
      let uid = null;
      if (tok) {
        try {
          uid = authService.verifyAccessToken(tok);
        } catch {
          // Expired/invalid token on web should still allow app-room identity via explicit userId.
          uid = null;
        }
      }
      if (!uid && uidFromPayload.length >= 8) uid = uidFromPayload;
      if (!uid) {
        ack?.({ ok: false, error: 'unauthorized' });
        return;
      }
      const prevApp = socket.data.appUserId;
      if (prevApp && prevApp !== uid) {
        socket.leave(`user:${prevApp}`);
      }
      socket.join(`user:${uid}`);
      socket.data.appUserId = uid;
      ack?.({ ok: true });
    } catch (e) {
      console.error('[socket identify_app]', e);
      ack?.({ ok: false, error: 'server_error' });
    }
  });

  socket.on('disconnect', (reason) => {
    const appUid = socket.data.appUserId;
    if (appUid) socket.leave(`user:${appUid}`);
    console.log(`[circle] client disconnected: ${socket.id} (${reason})`);
  });

  /** Discover / Explore: unauthenticated live viewer counts + member pulses (join/leave). */
  socket.on('circle_preview_subscribe', (payload) => {
    try {
      const raw =
        payload && typeof payload === 'object' && Array.isArray(payload.circleIds) ? payload.circleIds : [];
      const prev = socket.data.previewCircleIds;
      if (Array.isArray(prev)) {
        for (const id of prev) {
          const k = safePreviewCircleId(id);
          if (k) socket.leave(circleLiveRoom(k));
        }
      }
      const next = [];
      for (const x of raw) {
        if (next.length >= 48) break;
        const k = safePreviewCircleId(typeof x === 'string' ? x : '');
        if (k && !next.includes(k)) next.push(k);
      }
      socket.data.previewCircleIds = next;
      for (const k of next) {
        socket.join(circleLiveRoom(k));
      }
      for (const k of next) {
        emitCircleLiveUpdate(k);
      }
    } catch (e) {
      console.error('[socket circle_preview_subscribe]', e);
    }
  });

  socket.on('disconnecting', () => {
    try {
      const rooms = socket.rooms ? [...socket.rooms] : [];
      const touched = new Set();
      for (const r of rooms) {
        if (typeof r !== 'string' || !r.startsWith('circle_live:')) continue;
        touched.add(r.slice('circle_live:'.length));
      }
      for (const id of touched) {
        setImmediate(() => emitCircleLiveUpdate(id));
      }
    } catch {
      /* */
    }
  });

  socket.on('drops_upload_progress', (payload) => {
    try {
      const appUid = socket.data.appUserId;
      if (!appUid) return;
      if (!payload || typeof payload !== 'object') return;
      const p = {
        label: typeof payload.label === 'string' ? payload.label.slice(0, 80) : '',
        phase:
          payload.phase === 'preparing' ||
          payload.phase === 'uploading' ||
          payload.phase === 'processing' ||
          payload.phase === 'done' ||
          payload.phase === 'error'
            ? payload.phase
            : 'uploading',
        percentage: Number.isFinite(Number(payload.percentage)) ? Math.max(0, Math.min(100, Number(payload.percentage))) : 0,
        loadedBytes: Number.isFinite(Number(payload.loadedBytes)) ? Math.max(0, Number(payload.loadedBytes)) : 0,
        totalBytes: Number.isFinite(Number(payload.totalBytes)) ? Math.max(0, Number(payload.totalBytes)) : 0,
        etaSec:
          payload.etaSec == null || Number.isNaN(Number(payload.etaSec))
            ? null
            : Math.max(0, Math.round(Number(payload.etaSec))),
        message: typeof payload.message === 'string' ? payload.message.slice(0, 120) : '',
      };
      io.to(`user:${appUid}`).emit('drops_upload_progress', p);
    } catch (e) {
      console.error('[socket drops_upload_progress]', e);
    }
  });
});

  return io;
}

module.exports = { setupCircleSocket };
