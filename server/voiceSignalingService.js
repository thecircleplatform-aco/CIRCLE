const crypto = require('crypto');
const authService = require('./authService');
const dmP2pCallService = require('./dmP2pCallService');
const { hit } = require('./rateLimit');

function normalizeToken(input) {
  if (typeof input !== 'string') return '';
  const s = input.trim();
  if (!s) return '';
  if (s.toLowerCase().startsWith('bearer ')) return s.slice(7).trim();
  return s;
}

function safeString(v, max = 128) {
  if (typeof v !== 'string') return '';
  return v.trim().slice(0, max);
}

function sanitizeChatText(raw) {
  if (typeof raw !== 'string') return '';
  const s = raw.replace(/\r/g, '').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f]/g, '').trim();
  return s.slice(0, 500);
}

function setupVoiceSignaling(io) {
  const voiceNsp = io.of('/voice');
  setupVoiceSignaling.voiceNsp = voiceNsp;

  voiceNsp.use((socket, next) => {
    try {
      const hs = socket.handshake || {};
      const auth = hs.auth || {};
      const q = hs.query || {};
      const token = normalizeToken(auth.token || q.token || hs.headers?.authorization || '');
      const uidLegacy = safeString(auth.userId || q.userId || hs.headers?.['x-circle-user-id'], 64);
      let userId = token ? authService.verifyAccessToken(token) : null;
      if (!userId && uidLegacy.length >= 8) userId = uidLegacy;
      if (!userId) return next(new Error('unauthorized'));
      socket.data.userId = userId;
      return next();
    } catch {
      return next(new Error('unauthorized'));
    }
  });

  voiceNsp.on('connection', (socket) => {
    const userId = String(socket.data.userId || '');
    const joinedRooms = new Set();
    const mutedByRoom = new Map();

    const getParticipants = (roomId) => {
      const room = voiceNsp.adapter.rooms.get(roomId);
      if (!room) return [];
      const out = [];
      for (const sid of room) {
        const peer = voiceNsp.sockets.get(sid);
        if (!peer) continue;
        out.push({
          socketId: sid,
          userId: String(peer.data.userId || ''),
          muted: Boolean(peer.data.mutedByRoom?.get(roomId)),
        });
      }
      return out;
    };

    const voiceHit = (suffix, max = 100, windowMs = 10_000) =>
      hit(`voice:${suffix}:${userId}`, { max, windowMs });

    socket.on('voice:join_room', (payload, ack) => {
      const lim = voiceHit('join', 30, 10_000);
      if (!lim.ok) {
        ack?.({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
        return;
      }
      const roomId = safeString(payload?.roomId, 128);
      if (!roomId) {
        ack?.({ ok: false, error: 'bad_room_id' });
        return;
      }
      const dmGate = dmP2pCallService.assertCanJoinDmCallRoom(userId, roomId);
      if (!dmGate.ok) {
        ack?.({ ok: false, error: dmGate.error || 'dm_call_join_denied' });
        return;
      }
      socket.join(roomId);
      joinedRooms.add(roomId);
      mutedByRoom.set(roomId, false);
      socket.data.mutedByRoom = mutedByRoom;
      const participants = getParticipants(roomId);
      voiceNsp.to(roomId).emit('voice:presence', {
        roomId,
        participants,
        joinedUserId: userId,
      });
      ack?.({ ok: true, roomId, participants });
    });

    socket.on('voice:leave_room', (payload, ack) => {
      const roomId = safeString(payload?.roomId, 128);
      if (!roomId) {
        ack?.({ ok: false, error: 'bad_room_id' });
        return;
      }
      socket.leave(roomId);
      joinedRooms.delete(roomId);
      mutedByRoom.delete(roomId);
      const participants = getParticipants(roomId);
      voiceNsp.to(roomId).emit('voice:presence', {
        roomId,
        participants,
        leftUserId: userId,
      });
      ack?.({ ok: true, roomId });
    });

    socket.on('voice:mute', (payload, ack) => {
      const roomId = safeString(payload?.roomId, 128);
      if (!roomId || !joinedRooms.has(roomId)) {
        ack?.({ ok: false, error: 'not_in_room' });
        return;
      }
      const muted = Boolean(payload?.muted);
      mutedByRoom.set(roomId, muted);
      socket.data.mutedByRoom = mutedByRoom;
      voiceNsp.to(roomId).emit('voice:participant_muted', {
        roomId,
        userId,
        muted,
      });
      ack?.({ ok: true, roomId, muted });
    });

    socket.on('voice:signal', (payload, ack) => {
      const lim = voiceHit('signal', 240, 10_000);
      if (!lim.ok) {
        ack?.({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
        return;
      }
      const roomId = safeString(payload?.roomId, 128);
      const toSocketId = safeString(payload?.toSocketId, 64);
      if (!roomId || !joinedRooms.has(roomId) || !toSocketId) {
        ack?.({ ok: false, error: 'bad_signal_target' });
        return;
      }
      const signalType = safeString(payload?.signalType, 24);
      if (!['offer', 'answer', 'ice-candidate'].includes(signalType)) {
        ack?.({ ok: false, error: 'bad_signal_type' });
        return;
      }
      const toSock = voiceNsp.sockets.get(toSocketId);
      if (!toSock) {
        ack?.({ ok: false, error: 'target_offline' });
        return;
      }
      toSock.emit('voice:signal', {
        roomId,
        fromSocketId: socket.id,
        fromUserId: userId,
        signalType,
        payload: payload?.payload || null,
      });
      ack?.({ ok: true });
    });

    socket.on('voice:room_chat_send', (payload, ack) => {
      const lim = voiceHit('chat', 48, 60_000);
      if (!lim.ok) {
        ack?.({ ok: false, error: 'rate_limited', retryAfterMs: lim.retryAfterMs });
        return;
      }
      const roomId = safeString(payload?.roomId, 128);
      if (!roomId || !joinedRooms.has(roomId)) {
        ack?.({ ok: false, error: 'not_in_room' });
        return;
      }
      const dmGate = dmP2pCallService.assertCanJoinDmCallRoom(userId, roomId);
      if (!dmGate.ok) {
        ack?.({ ok: false, error: dmGate.error || 'dm_call_join_denied' });
        return;
      }
      const text = sanitizeChatText(payload?.text);
      if (!text.length) {
        ack?.({ ok: false, error: 'empty' });
        return;
      }
      const message = {
        id: typeof crypto.randomUUID === 'function' ? crypto.randomUUID() : `m_${Date.now()}_${Math.random().toString(16).slice(2)}`,
        roomId,
        userId,
        text,
        sentAt: Date.now(),
      };
      voiceNsp.to(roomId).emit('voice:room_chat', message);
      ack?.({ ok: true, message });
    });

    socket.on('disconnect', () => {
      for (const roomId of joinedRooms) {
        const participants = getParticipants(roomId);
        voiceNsp.to(roomId).emit('voice:presence', {
          roomId,
          participants,
          leftUserId: userId,
        });
      }
    });
  });
}

function emitVoiceHostModeration(payload) {
  const nsp = setupVoiceSignaling.voiceNsp;
  if (!nsp) return;
  const roomId = safeString(payload?.roomId, 128);
  const action = safeString(payload?.action, 24);
  const actorUserId = safeString(payload?.actorUserId, 64);
  const targetUserId = safeString(payload?.targetUserId, 64);
  if (!roomId || !action) return;
  const participantsForRoom = () => {
    const room = nsp.adapter.rooms.get(roomId);
    if (!room) return [];
    const out = [];
    for (const sid of room) {
      const peer = nsp.sockets.get(sid);
      if (!peer) continue;
      out.push({
        socketId: sid,
        userId: String(peer.data.userId || ''),
        muted: Boolean(peer.data.mutedByRoom?.get(roomId)),
      });
    }
    return out;
  };
  if (action === 'end') {
    nsp.to(roomId).emit('voice:room_ended', { roomId, actorUserId });
    const room = nsp.adapter.rooms.get(roomId);
    if (room) {
      for (const sid of room) {
        const peer = nsp.sockets.get(sid);
        if (!peer) continue;
        try {
          peer.leave(roomId);
          if (peer.data?.mutedByRoom?.delete) peer.data.mutedByRoom.delete(roomId);
        } catch {
          /* */
        }
      }
    }
    nsp.to(roomId).emit('voice:presence', { roomId, participants: [], leftUserId: actorUserId || undefined });
    return;
  }
  if (!targetUserId) return;
  const room = nsp.adapter.rooms.get(roomId);
  if (!room) return;
  for (const sid of room) {
    const peer = nsp.sockets.get(sid);
    if (!peer) continue;
    if (String(peer.data.userId || '') !== targetUserId) continue;
    if (action === 'mute') {
      peer.emit('voice:host_muted', { roomId, actorUserId, targetUserId, muted: true });
    } else if (action === 'remove') {
      peer.emit('voice:kicked', { roomId, actorUserId, targetUserId });
      try {
        peer.leave(roomId);
        if (peer.data?.mutedByRoom?.delete) peer.data.mutedByRoom.delete(roomId);
      } catch {
        /* */
      }
    }
  }
  if (action === 'remove') {
    nsp.to(roomId).emit('voice:presence', {
      roomId,
      participants: participantsForRoom(),
      leftUserId: targetUserId,
    });
  }
}

module.exports = { setupVoiceSignaling, emitVoiceHostModeration };
