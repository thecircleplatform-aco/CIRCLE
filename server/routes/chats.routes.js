const express = require('express');
const { requireAuth } = require('../authMiddleware');
const circleSpaceService = require('../circleSpaceService');
const messageService = require('../messageService');
const dmPrefsService = require('../dmPrefsService');
const notificationService = require('../notificationService');
const aiAssistantService = require('../aiAssistantService');
const officialBroadcastService = require('../officialBroadcastService');

function createChatsRouter({ getCircleSocketIo = () => null } = {}) {
  const r = express.Router();

r.post('/dm/open', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const peer = body.peerUserId ?? body.userId;
    if (typeof peer === 'string' && peer.startsWith('support:')) {
      const supportTarget = peer.slice('support:'.length).trim();
      const out = await circleSpaceService.openOrCreateSupportThread(req.circleUserId, supportTarget);
      return res.status(200).json({ ok: true, ...out });
    }
    if (
      String(peer || '').trim() === officialBroadcastService.CIRCLE_OFFICIAL_USER_ID &&
      req.circleUserId !== officialBroadcastService.CIRCLE_OFFICIAL_USER_ID
    ) {
      const out = await officialBroadcastService.ensureOfficialBroadcastInbox(req.circleUserId);
      return res.status(200).json({ ok: true, ...out });
    }
    const out = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[dm open]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/support/open', requireAuth(), async (req, res) => {
  try {
    const targetUserId = String((req.body || {}).targetUserId || '').trim();
    if (!targetUserId) return res.status(400).json({ ok: false, error: 'bad_request' });
    const out = await circleSpaceService.openOrCreateSupportThread(req.circleUserId, targetUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') return res.status(400).json({ ok: false, error: 'bad_peer' });
    if (e.code === 'PEER_NOT_FOUND') return res.status(404).json({ ok: false, error: 'peer_not_found' });
    if (e.code === 'FORBIDDEN') return res.status(403).json({ ok: false, error: 'forbidden' });
    console.error('[support open]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/ai-assistant/ensure', requireAuth(), async (req, res) => {
  try {
    const kind = (req.body || {}).kind ?? (req.body || {}).targetId ?? (req.body || {}).target;
    const out = await aiAssistantService.ensureAssistantChat(req.circleUserId, kind);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST' || e.message === 'bad_assistant_target') {
      return res.status(400).json({ ok: false, error: 'bad_assistant_target' });
    }
    if (e.code === 'UNAUTHORIZED') {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    console.error('[ai-assistant ensure]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/official-broadcast/compose-chat', requireAuth(), async (req, res) => {
  try {
    const canCompose = await officialBroadcastService.canComposeBroadcast(req.circleUserId);
    if (!canCompose) {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    const chatId = await officialBroadcastService.ensureOfficialComposeLogChat();
    res.status(200).json({
      ok: true,
      chatId,
      peerUserId: officialBroadcastService.CIRCLE_OFFICIAL_USER_ID,
      peerDisplayName: 'Circle Official',
      title: 'Circle Official',
    });
  } catch (e) {
    console.error('[official-broadcast compose-chat]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/official-broadcast/ensure', requireAuth(), async (req, res) => {
  try {
    const out = await officialBroadcastService.getOfficialBroadcastListRow(req.circleUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'UNAUTHORIZED') {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    console.error('[official-broadcast ensure]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/official-broadcast/compose-access', requireAuth(), async (req, res) => {
  try {
    const canCompose = await officialBroadcastService.canComposeBroadcast(req.circleUserId);
    res.status(200).json({
      ok: true,
      canCompose,
      isOfficialAccount: req.circleUserId === officialBroadcastService.CIRCLE_OFFICIAL_USER_ID,
    });
  } catch (e) {
    console.error('[official-broadcast compose-access]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/official-broadcast/send', requireAuth(), async (req, res) => {
  try {
    const payload = req.body || {};
    const body = payload.body && typeof payload.body === 'object' ? payload.body : payload;
    const userIds = Array.isArray(payload.userIds) ? payload.userIds : undefined;
    const out = await officialBroadcastService.broadcastMessage({
      senderId: req.circleUserId,
      body,
      userIds,
    });
    res.status(200).json(out);
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    console.error('[official-broadcast send]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/official-broadcast/feedback/:messageId', requireAuth(), async (req, res) => {
  try {
    const messageId = String(req.params.messageId || '').trim();
    const out = await officialBroadcastService.getAnnouncementFeedback(req.circleUserId, messageId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[official-broadcast feedback get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/official-broadcast/feedback', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const messageId = String(body.messageId || '').trim();
    const rating = String(body.rating || '').trim();
    const feedbackText = typeof body.feedbackText === 'string' ? body.feedbackText : '';
    const out = await officialBroadcastService.upsertAnnouncementFeedback(
      req.circleUserId,
      messageId,
      rating,
      feedbackText
    );
    res.status(200).json(out);
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[official-broadcast feedback post]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.delete('/official-broadcast/posts/:messageId', requireAuth(), async (req, res) => {
  try {
    const messageId = String(req.params.messageId || '').trim();
    const out = await officialBroadcastService.hardDeleteOfficialAnnouncement(
      req.circleUserId,
      messageId
    );
    getCircleSocketIo()
      ?.to(`chat:${out.chatId}`)
      .emit('message_purged', { chatId: out.chatId, messageId: out.messageId });
    res.status(200).json(out);
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    console.error('[official-broadcast post delete]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.patch('/official-broadcast/posts/:messageId', requireAuth(), async (req, res) => {
  try {
    const messageId = String(req.params.messageId || '').trim();
    const text = typeof req.body?.text === 'string' ? req.body.text : '';
    const out = await officialBroadcastService.editOfficialAnnouncementText(
      req.circleUserId,
      messageId,
      text
    );
    if (out.message) {
      getCircleSocketIo()?.to(`chat:${out.chatId}`).emit('receive_message', out.message);
    }
    res.status(200).json(out);
  } catch (e) {
    if (e.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'BAD_REQUEST' || e.code === 'EDIT_UNSUPPORTED') {
      return res.status(400).json({ ok: false, error: String(e.code).toLowerCase() });
    }
    console.error('[official-broadcast post edit]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

function mapAutoDeleteToSec(v) {
  if (v === '1d' || v === 86400) return 86400;
  if (v === '7d' || v === 604800) return 604800;
  return 0;
}

r.get('/dm/prefs', requireAuth(), async (req, res) => {
  try {
    const peer = typeof req.query.peerUserId === 'string' ? req.query.peerUserId.trim() : '';
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[dm prefs get]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/dm/prefs', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const peer = String(body.peerUserId || '').trim();
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const open = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    const autoIn = body.autoDelete;
    const autoDeleteSec =
      autoIn !== undefined && autoIn !== null ? mapAutoDeleteToSec(autoIn) : undefined;
    await dmPrefsService.upsertMemberPref(req.circleUserId, open.chatId, {
      autoDeleteSec: typeof autoDeleteSec === 'number' ? autoDeleteSec : undefined,
      disableSharing: typeof body.disableSharing === 'boolean' ? body.disableSharing : undefined,
    });
    const dmPrefs = await dmPrefsService.getSummaryForViewer(open.chatId, req.circleUserId);
    res.status(200).json({ ok: true, chatId: open.chatId, dmPrefs });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    if (e.code === 'BAD_PEER') {
      return res.status(400).json({ ok: false, error: 'bad_peer' });
    }
    if (e.code === 'PEER_NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'peer_not_found' });
    }
    console.error('[dm prefs post]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/dm/secret', requireAuth(), async (req, res) => {
  try {
    const peer = String((req.body || {}).peerUserId || '').trim();
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const open = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    await dmPrefsService.markSecretChat(open.chatId, req.circleUserId);
    const dmPrefs = await dmPrefsService.getSummaryForViewer(open.chatId, req.circleUserId);
    res.status(200).json({ ok: true, chatId: open.chatId, isSecret: true, dmPrefs });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[dm secret]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/dm/gift', requireAuth(), async (req, res) => {
  try {
    const body = req.body || {};
    const peer = String(body.peerUserId || '').trim();
    if (!peer) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const emoji = String(body.emoji || '🎁').trim().slice(0, 16) || '🎁';
    const note = typeof body.note === 'string' ? body.note.trim().slice(0, 240) : '';
    const open = await circleSpaceService.openOrCreateDm(req.circleUserId, peer);
    await dmPrefsService.recordGift({
      chatId: open.chatId,
      fromUserId: req.circleUserId,
      toUserId: peer,
      emoji,
      note,
    });
    await notificationService.createNotification({
      userId: peer,
      kind: 'dm_gift',
      title: 'You received a gift',
      body: note || `Someone sent you ${emoji}`,
      actorUserId: req.circleUserId,
    });
    res.status(200).json({ ok: true });
  } catch (e) {
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e.code === 'USER_BLOCKED') {
      return res.status(403).json({ ok: false, error: 'user_blocked' });
    }
    console.error('[dm gift]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/dm', requireAuth(), async (req, res) => {
  try {
    const limit = Number(req.query.limit) || 30;
    const search = typeof req.query.search === 'string' ? req.query.search : '';
    const rows = await circleSpaceService.listDmChats(req.circleUserId, { limit, search });
    res.status(200).json({ ok: true, chats: rows });
  } catch (e) {
    console.error('[dm list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

/** Remove a 1:1 DM from the viewer’s list (server-backed; see `dm_chat_member_prefs.hidden_from_list`). */
r.post('/dm/hide', requireAuth(), async (req, res) => {
  try {
    const peerUserId =
      typeof req.body?.peerUserId === 'string'
        ? req.body.peerUserId.trim()
        : typeof req.body?.peer_user_id === 'string'
          ? req.body.peer_user_id.trim()
          : '';
    if (!peerUserId) {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    const out = await circleSpaceService.hideDmFromList(req.circleUserId, peerUserId);
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e.code === 'BAD_REQUEST') {
      return res.status(400).json({ ok: false, error: 'bad_request' });
    }
    if (e.code === 'NOT_FOUND') {
      return res.status(404).json({ ok: false, error: 'not_found' });
    }
    if (e.code === 'FORBIDDEN' || e.code === 'NOT_DM') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[dm hide]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/session', async (req, res) => {
  try {
    const body = req.body || {};
    const out = await messageService.bootstrapSession({
      userId: typeof body.userId === 'string' ? body.userId : null,
      displayName: body.displayName,
    });
    res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[session]', e);
    res.status(500).json({ ok: false, error: 'session_failed' });
  }
});

r.post('/chats/:chatId/mark-read', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    const isDm = (await messageService.getDmPeerLastReadAt(req.circleUserId, chatId)) != null;
    const out = await messageService.markChatRead(req.circleUserId, chatId);
    if (!out.ok) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    if (isDm && getCircleSocketIo()) {
      getCircleSocketIo().to(`chat:${chatId}`).emit('dm_read_state', {
        chatId,
        readerUserId: req.circleUserId,
        readAt: out.readAt,
      });
    }
    res.status(200).json({ ok: true });
  } catch (e) {
    console.error('[mark-read]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/chats/:chatId/messages', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const limit = Number(req.query.limit) || 80;
    const before =
      typeof req.query.before === 'string' && req.query.before.length > 0
        ? req.query.before
        : null;
    const messages = await messageService.listMessages(chatId, {
      limit,
      before,
      viewerUserId: req.circleUserId,
    });
    const dmPeerLastReadAt = await messageService.getDmPeerLastReadAt(req.circleUserId, chatId);
    res.status(200).json({
      ok: true,
      messages,
      ...(dmPeerLastReadAt != null ? { dmPeerLastReadAt } : {}),
    });
  } catch (e) {
    console.error('[messages list]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/chats/:chatId/messages/views', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    const body = req.body && typeof req.body === 'object' ? req.body : {};
    const messageIds = Array.isArray(body.messageIds)
      ? body.messageIds
      : Array.isArray(body.message_ids)
        ? body.message_ids
        : [];
    const deviceFingerprint =
      body.deviceFingerprint ?? body.device_fingerprint ?? body.mobileFingerprint ?? '';
    const { counts } = await messageService.recordMessageViews(
      chatId,
      req.circleUserId,
      messageIds,
      deviceFingerprint
    );
    return res.status(200).json({ ok: true, counts });
  } catch (e) {
    if (e?.code === 'BAD_DEVICE_FINGERPRINT') {
      return res.status(400).json({ ok: false, error: 'bad_device_fingerprint' });
    }
    if (e?.code === 'NOT_MEMBER') {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    console.error('[message views]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/chats/:chatId/messages/:messageId/read-summary', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  try {
    const out = await messageService.getMessageReadSummary(chatId, messageId, req.circleUserId);
    if (!out) {
      return res.status(200).json({
        ok: true,
        messageId,
        readers: [],
        unavailable: true,
      });
    }
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    if (e?.code === 'NOT_SENDER' || e?.code === 'FORBIDDEN' || e?.code === 'NOT_GROUP_CHAT') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    if (e?.code === 'UNAUTHORIZED') {
      return res.status(401).json({ ok: false, error: 'unauthorized' });
    }
    console.error('[read-summary]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/chats/:chatId/discussion-sessions', requireAuth(), async (req, res) => {
  const { chatId } = req.params;
  try {
    const sessions = await messageService.listActiveDiscussionSessions(chatId, req.circleUserId);
    return res.status(200).json({ ok: true, sessions });
  } catch (e) {
    if (e?.code === 'FORBIDDEN') {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    console.error('[discussion-sessions]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.get('/chats/:chatId/messages/:messageId/discussion-session', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  try {
    const out = await messageService.getDiscussionSessionForRoot(chatId, messageId, req.circleUserId);
    if (out == null) {
      return res.status(403).json({ ok: false, error: 'forbidden' });
    }
    return res.status(200).json({ ok: true, ...out });
  } catch (e) {
    console.error('[discussion-session]', e);
    return res.status(500).json({ ok: false, error: 'server_error' });
  }
});

r.post('/chats/:chatId/messages/:messageId/discussion-session/close', requireAuth(), async (req, res) => {
    const { chatId, messageId } = req.params;
    try {
      const out = await messageService.closeDiscussionSession({
        chatId,
        rootMessageId: messageId,
        userId: req.circleUserId,
      });
      return res.status(200).json({ ok: true, ...out });
    } catch (e) {
      if (e?.code === 'FORBIDDEN') {
        return res.status(403).json({ ok: false, error: 'forbidden' });
      }
      if (e?.code === 'BAD_REQUEST') {
        return res.status(400).json({ ok: false, error: 'bad_request' });
      }
      console.error('[discussion-session-close]', e);
      return res.status(500).json({ ok: false, error: 'server_error' });
    }
});

r.get('/chats/:chatId/messages/:messageId/thread', requireAuth(), async (req, res) => {
  const { chatId, messageId } = req.params;
  try {
    if (!(await messageService.isMember(req.circleUserId, chatId))) {
      return res.status(403).json({ ok: false, error: 'not_member' });
    }
    const limit = Number(req.query.limit) || 80;
    const before =
      typeof req.query.before === 'string' && req.query.before.length > 0
        ? req.query.before
        : null;
    const messages = await messageService.listThreadReplies(chatId, messageId, {
      limit,
      before,
      viewerUserId: req.circleUserId,
    });
    res.status(200).json({ ok: true, messages });
  } catch (e) {
    console.error('[message thread]', e);
    res.status(500).json({ ok: false, error: 'server_error' });
  }
});
  return r;
}

module.exports = { createChatsRouter };
