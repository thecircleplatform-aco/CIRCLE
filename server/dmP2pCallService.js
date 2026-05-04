const crypto = require('crypto');
const { one } = require('./db');
const { hit } = require('./rateLimit');
const messageService = require('./messageService');
const userCallPrefsService = require('./userCallPrefsService');

const RING_MS = 30_000;
const STALE_RING_GRACE_MS = 10_000;
const STALE_ACTIVE_MS = 2 * 60 * 60 * 1000;

/** @type {() => import('socket.io').Server | null} */
let socketIoGetter = () => null;

function bindSocketIo(getter) {
  socketIoGetter = typeof getter === 'function' ? getter : () => null;
}

function ioRef() {
  try {
    return socketIoGetter();
  } catch {
    return null;
  }
}

/** @typedef {{ callId: string; chatId: string; kind: 'audio'|'video'; callerId: string; calleeId: string; state: 'ringing'|'active'; createdAt: number; acceptedAt?: number; ringTimer: ReturnType<typeof setTimeout> | null }} DmCall */

/** @type {Map<string, DmCall>} */
const activeCalls = new Map();
/** @type {Map<string, Set<string>>} */
const userBusy = new Map();

function signalingRoomId(callId) {
  return `dmcall:${callId}`;
}

function markBusy(userId, callId) {
  let s = userBusy.get(userId);
  if (!s) {
    s = new Set();
    userBusy.set(userId, s);
  }
  s.add(callId);
}

function unmarkBusy(userId, callId) {
  const s = userBusy.get(userId);
  if (!s) return;
  s.delete(callId);
  if (s.size === 0) userBusy.delete(userId);
}

function isUserBusy(userId) {
  const s = userBusy.get(userId);
  return Boolean(s && s.size > 0);
}

function clearRingTimer(call) {
  if (call.ringTimer) {
    clearTimeout(call.ringTimer);
    call.ringTimer = null;
  }
}

/**
 * WebRTC `/voice` room join: only `dmcall:<uuid>` rooms are restricted.
 * Caller may join while ringing; callee only after accept (`active`).
 */
function assertCanJoinDmCallRoom(userId, roomId) {
  const rid = typeof roomId === 'string' ? roomId.trim() : '';
  if (!rid.startsWith('dmcall:')) {
    return { ok: true };
  }
  const callId = rid.slice('dmcall:'.length);
  const call = activeCalls.get(callId);
  if (!call) {
    return { ok: false, error: 'unknown_call' };
  }
  if (call.callerId !== userId && call.calleeId !== userId) {
    return { ok: false, error: 'not_party' };
  }
  if (call.state === 'ringing' && userId === call.calleeId) {
    return { ok: false, error: 'not_accepted' };
  }
  return { ok: true };
}

async function resolveDmPair(chatId) {
  const row = await one(
    `SELECT user1_id AS a, user2_id AS b FROM private_chats WHERE chat_id = ? LIMIT 1`,
    [chatId]
  );
  if (!row) return null;
  return { a: String(row.a || ''), b: String(row.b || '') };
}

async function finalizeCall(call, { systemLine }) {
  clearRingTimer(call);
  activeCalls.delete(call.callId);
  unmarkBusy(call.callerId, call.callId);
  unmarkBusy(call.calleeId, call.callId);
  let line = systemLine;
  if (line) {
    try {
      const skip = await userCallPrefsService.shouldSkipCallHistorySystemLine(call.callerId, call.calleeId);
      if (skip) line = null;
    } catch {
      /* keep line */
    }
  }
  if (line) {
    try {
      const io = ioRef();
      const messageId = await messageService.insertDmSystemNotice(call.chatId, line);
      if (io && messageId) {
        await messageService.emitReceiveMessageToChatSockets(io, call.chatId, messageId);
      }
    } catch (e) {
      console.warn('[dm_p2p] system notice failed', e instanceof Error ? e.message : e);
    }
  }
}

/**
 * Defensive cleanup for local/dev interruptions where cancel/end events may not fire.
 * Ensures `userBusy` does not keep users blocked forever with 409 conflicts.
 */
function pruneStaleBusyCalls() {
  const now = Date.now();
  for (const call of activeCalls.values()) {
    if (call.state === 'ringing') {
      if (now - Number(call.createdAt || 0) > RING_MS + STALE_RING_GRACE_MS) {
        clearRingTimer(call);
        activeCalls.delete(call.callId);
        unmarkBusy(call.callerId, call.callId);
        unmarkBusy(call.calleeId, call.callId);
      }
      continue;
    }
    if (call.state === 'active') {
      const startedAt = Number(call.acceptedAt || call.createdAt || 0);
      if (now - startedAt > STALE_ACTIVE_MS) {
        clearRingTimer(call);
        activeCalls.delete(call.callId);
        unmarkBusy(call.callerId, call.callId);
        unmarkBusy(call.calleeId, call.callId);
      }
    }
  }
}

function isUserPresentInVoiceRoom(userId, roomId) {
  try {
    const io = ioRef();
    if (!io) return false;
    const voice = io.of('/voice');
    const room = voice.adapter.rooms.get(roomId);
    if (!room || room.size === 0) return false;
    for (const sid of room) {
      const s = voice.sockets.get(sid);
      if (!s) continue;
      if (String(s.data?.userId || '') === userId) return true;
    }
  } catch {
    /* no-op */
  }
  return false;
}

/**
 * Clears "ghost busy" states so failed client flows do not lock users with 409 conflicts.
 * This is intentionally conservative: only removes stale/non-live ringing/active calls.
 */
async function releaseGhostBusyForUser(userId) {
  const ids = [...(userBusy.get(userId) || [])];
  if (!ids.length) return;
  const now = Date.now();
  for (const callId of ids) {
    const call = activeCalls.get(callId);
    if (!call) {
      unmarkBusy(userId, callId);
      continue;
    }
    const roomId = signalingRoomId(call.callId);
    if (call.state === 'ringing') {
      // Caller failed before signaling join/cancel; don't block next attempts.
      const callerPresent = isUserPresentInVoiceRoom(call.callerId, roomId);
      if (!callerPresent && now - Number(call.createdAt || 0) > 5_000) {
        await finalizeCall(call, { systemLine: null });
      }
      continue;
    }
    if (call.state === 'active') {
      const callerPresent = isUserPresentInVoiceRoom(call.callerId, roomId);
      const calleePresent = isUserPresentInVoiceRoom(call.calleeId, roomId);
      const startedAt = Number(call.acceptedAt || call.createdAt || 0);
      if (!callerPresent && !calleePresent && now - startedAt > 10_000) {
        await finalizeCall(call, { systemLine: null });
      }
    }
  }
}

async function startCall(actorId, body) {
  pruneStaleBusyCalls();
  await releaseGhostBusyForUser(actorId);
  const lim = hit(`dm_p2p_start:${actorId}`, { max: 30, windowMs: 60_000 });
  if (!lim.ok) {
    return { ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs, status: 429 };
  }
  const chatId = typeof body.chatId === 'string' ? body.chatId.trim() : '';
  const kind = body.kind === 'video' ? 'video' : 'audio';
  if (!chatId) {
    return { ok: false, error: 'bad_request', status: 400 };
  }
  if (!(await messageService.isMember(actorId, chatId))) {
    return { ok: false, error: 'forbidden', status: 403 };
  }
  const pair = await resolveDmPair(chatId);
  if (!pair) {
    return { ok: false, error: 'not_dm', status: 400 };
  }
  const calleeId = pair.a === actorId ? pair.b : pair.b === actorId ? pair.a : '';
  if (!calleeId) {
    return { ok: false, error: 'not_member', status: 403 };
  }
  const gate = await userCallPrefsService.assertCalleeAllowsIncomingCall(actorId, calleeId);
  if (!gate.ok) {
    return { ok: false, error: gate.error || 'forbidden', status: gate.status || 403 };
  }
  await releaseGhostBusyForUser(calleeId);
  if (isUserBusy(actorId)) {
    return { ok: false, error: 'busy_self', status: 409 };
  }
  if (isUserBusy(calleeId)) {
    return { ok: false, error: 'busy_peer', status: 409 };
  }

  const callId = crypto.randomUUID();
  const roomId = signalingRoomId(callId);
  const callerDisplayName =
    typeof body.callerDisplayName === 'string' ? body.callerDisplayName.trim().slice(0, 80) : '';

  /** @type {DmCall} */
  const call = {
    callId,
    chatId,
    kind,
    callerId: actorId,
    calleeId,
    state: 'ringing',
    createdAt: Date.now(),
    ringTimer: null,
  };
  activeCalls.set(callId, call);
  markBusy(actorId, callId);
  markBusy(calleeId, callId);

  call.ringTimer = setTimeout(() => {
    void (async () => {
      const c = activeCalls.get(callId);
      if (!c || c.state !== 'ringing') return;
      const line = c.kind === 'video' ? 'Missed video call' : 'Missed voice call';
      await finalizeCall(c, { systemLine: line });
      const io = ioRef();
      if (io) {
        io.to(`user:${c.callerId}`).emit('dm_p2p_call_event', { type: 'timeout', callId });
        io.to(`user:${c.calleeId}`).emit('dm_p2p_call_event', { type: 'timeout', callId });
      }
    })();
  }, RING_MS);

  const io = ioRef();
  if (io) {
    io.to(`user:${actorId}`).emit('dm_p2p_call_event', { type: 'ringing', callId });
    io.to(`user:${calleeId}`).emit('dm_p2p_call_invite', {
      callId,
      chatId,
      kind,
      callerUserId: actorId,
      callerDisplayName: callerDisplayName || 'Someone',
      signalingRoomId: roomId,
    });
  }

  return {
    ok: true,
    callId,
    signalingRoomId: roomId,
    calleeUserId: calleeId,
    status: 200,
  };
}

async function acceptCall(actorId, callIdRaw) {
  const callId = String(callIdRaw || '').trim();
  const call = activeCalls.get(callId);
  if (!call) {
    return { ok: false, error: 'not_found', status: 404 };
  }
  if (call.calleeId !== actorId) {
    return { ok: false, error: 'forbidden', status: 403 };
  }
  if (call.state !== 'ringing') {
    return { ok: false, error: 'bad_state', status: 400 };
  }
  call.state = 'active';
  call.acceptedAt = Date.now();
  clearRingTimer(call);

  const io = ioRef();
  if (io) {
    io.to(`user:${call.callerId}`).emit('dm_p2p_call_event', {
      type: 'accepted',
      callId,
      signalingRoomId: signalingRoomId(callId),
    });
  }
  return { ok: true, signalingRoomId: signalingRoomId(callId), status: 200 };
}

async function declineCall(actorId, callIdRaw) {
  const callId = String(callIdRaw || '').trim();
  const call = activeCalls.get(callId);
  if (!call) {
    return { ok: false, error: 'not_found', status: 404 };
  }
  if (call.calleeId !== actorId) {
    return { ok: false, error: 'forbidden', status: 403 };
  }
  if (call.state !== 'ringing') {
    return { ok: false, error: 'bad_state', status: 400 };
  }
  const line = call.kind === 'video' ? 'Video call declined' : 'Voice call declined';
  await finalizeCall(call, { systemLine: line });
  const io = ioRef();
  if (io) {
    io.to(`user:${call.callerId}`).emit('dm_p2p_call_event', { type: 'declined', callId });
  }
  return { ok: true, status: 200 };
}

async function cancelCall(actorId, callIdRaw) {
  const callId = String(callIdRaw || '').trim();
  const call = activeCalls.get(callId);
  if (!call) {
    return { ok: false, error: 'not_found', status: 404 };
  }
  if (call.callerId !== actorId) {
    return { ok: false, error: 'forbidden', status: 403 };
  }
  if (call.state !== 'ringing') {
    return { ok: false, error: 'bad_state', status: 400 };
  }
  const line = call.kind === 'video' ? 'Video call cancelled' : 'Voice call cancelled';
  await finalizeCall(call, { systemLine: line });
  const io = ioRef();
  if (io) {
    io.to(`user:${call.calleeId}`).emit('dm_p2p_call_event', { type: 'cancelled', callId });
  }
  return { ok: true, status: 200 };
}

function formatDurationLine(kind, durationMs) {
  const sec = Math.max(0, Math.round(Number(durationMs) || 0) / 1000);
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  const mmss = `${m}:${String(s).padStart(2, '0')}`;
  return kind === 'video' ? `Video call lasted ${mmss}` : `Voice call lasted ${mmss}`;
}

async function endCall(actorId, callIdRaw, body) {
  const callId = String(callIdRaw || '').trim();
  const call = activeCalls.get(callId);
  if (!call) {
    return { ok: false, error: 'not_found', status: 404 };
  }
  if (call.callerId !== actorId && call.calleeId !== actorId) {
    return { ok: false, error: 'forbidden', status: 403 };
  }
  if (call.state !== 'active') {
    return { ok: false, error: 'bad_state', status: 400 };
  }
  const durationMs =
    typeof body?.durationMs === 'number' && Number.isFinite(body.durationMs)
      ? Math.max(0, Math.min(24 * 60 * 60 * 1000, Math.round(body.durationMs)))
      : 0;
  const line = formatDurationLine(call.kind, durationMs);
  const other = call.callerId === actorId ? call.calleeId : call.callerId;
  await finalizeCall(call, { systemLine: line });
  const io = ioRef();
  if (io) {
    io.to(`user:${other}`).emit('dm_p2p_call_event', { type: 'remote_ended', callId });
  }
  return { ok: true, status: 200 };
}

module.exports = {
  bindSocketIo,
  signalingRoomId,
  assertCanJoinDmCallRoom,
  startCall,
  acceptCall,
  declineCall,
  cancelCall,
  endCall,
};
