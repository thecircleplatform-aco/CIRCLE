const authService = require('./authService');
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

function setupVoiceSignaling(io) {
  const voiceNsp = io.of('/voice');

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
      const roomId = safeString(payload?.roomId, 64);
      if (!roomId) {
        ack?.({ ok: false, error: 'bad_room_id' });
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
      const roomId = safeString(payload?.roomId, 64);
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
      const roomId = safeString(payload?.roomId, 64);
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
      const roomId = safeString(payload?.roomId, 64);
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

module.exports = { setupVoiceSignaling };
