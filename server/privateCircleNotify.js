const { one, many } = require('./db');
const notificationService = require('./notificationService');
const pushService = require('./pushService');

async function privateCircleMetaForChat(chatId) {
  const row = await one(
    `SELECT pc.id AS private_circle_id, pc.title, pcc.id AS channel_id, pcc.title AS channel_title
       FROM private_circle_channels pcc
       JOIN private_circles pc ON pc.id = pcc.private_circle_id
      WHERE pcc.chat_id = ?
      LIMIT 1`,
    [chatId]
  );
  if (!row) return null;
  return {
    privateCircleId: String(row.private_circle_id),
    circleTitle: String(row.title || 'Private Circle'),
    channelId: String(row.channel_id),
    channelTitle: String(row.channel_title || 'Chat'),
  };
}

function extractMentionCircleIds(text) {
  const out = new Set();
  const raw = String(text || '');
  const re = /@([A-Z]{2}\d{6,12})/gi;
  let m;
  while ((m = re.exec(raw)) !== null) {
    out.add(m[1].toUpperCase());
  }
  return [...out];
}

/**
 * After a message is saved in a private-circle channel chat.
 */
async function onPrivateCircleChannelMessage(io, chatId, messageId, senderUserId) {
  const meta = await privateCircleMetaForChat(chatId);
  if (!meta) return;
  const row = await one(`SELECT text, type FROM messages WHERE id = ? LIMIT 1`, [messageId]);
  if (!row || String(row.type || '') !== 'text') return;
  const mentionIds = extractMentionCircleIds(row.text);
  if (!mentionIds.length) return;
  const members = await many(
    `SELECT u.id AS user_id, u.circle_id, u.notify_mentions
       FROM private_circle_members pcm
       JOIN users u ON u.id = pcm.user_id
      WHERE pcm.private_circle_id = ?`,
    [meta.privateCircleId]
  );
  const sender = String(senderUserId || '');
  const senderRow = await one(`SELECT display_name FROM users WHERE id = ? LIMIT 1`, [sender]);
  const senderName =
    senderRow?.display_name && String(senderRow.display_name).trim()
      ? String(senderRow.display_name).trim().slice(0, 64)
      : 'Someone';
  for (const cid of mentionIds) {
    const hit = members.find((m) => String(m.circle_id || '').toUpperCase() === cid);
    if (!hit || Number(hit.notify_mentions || 0) !== 1) continue;
    const uid = String(hit.user_id);
    if (uid === sender) continue;
    await notificationService.createNotification({
      userId: uid,
      kind: 'private_circle_mention',
      title: `${meta.circleTitle} · #${meta.channelTitle}`,
      body: `${senderName} mentioned you`,
      actorUserId: sender,
    });
    await pushService.sendPrivateCirclePush({
      userIds: [uid],
      title: meta.circleTitle,
      subtitle: `#${meta.channelTitle}`,
      body: `${senderName} mentioned you`,
      data: {
        scope: 'private_circle_mention',
        privateCircleId: meta.privateCircleId,
        chatId: String(chatId),
        messageId: String(messageId),
        chatMode: 'group',
        targetId: String(chatId),
      },
      io,
      chatId,
    });
  }
}

async function notifyPrivateCircleEvent(io, privateCircleId, eventId, actorUserId) {
  const pc = await one(`SELECT title FROM private_circles WHERE id = ? LIMIT 1`, [privateCircleId]);
  const ev = await one(`SELECT title, starts_at FROM private_circle_events WHERE id = ? LIMIT 1`, [eventId]);
  if (!pc || !ev) return;
  const members = await many(
    `SELECT pcm.user_id FROM private_circle_members pcm
      JOIN users u ON u.id = pcm.user_id
     WHERE pcm.private_circle_id = ? AND pcm.user_id <> ? AND u.notify_circle_activity = 1`,
    [privateCircleId, actorUserId]
  );
  const title = String(pc.title || 'Private Circle');
  const when = new Date(Number(ev.starts_at || Date.now())).toLocaleString();
  const body = `New event: ${String(ev.title || 'Event')} · ${when}`;
  for (const m of members) {
    const uid = String(m.user_id);
    await notificationService.createNotification({
      userId: uid,
      kind: 'private_circle_event',
      title,
      body,
      actorUserId,
    });
  }
  const ids = members.map((m) => String(m.user_id)).filter(Boolean);
  if (ids.length) {
    await pushService.sendPrivateCirclePush({
      userIds: ids,
      title,
      subtitle: 'Event',
      body,
      data: {
        scope: 'private_circle_event',
        privateCircleId: String(privateCircleId),
        eventId: String(eventId),
        chatMode: 'privateCircle',
        targetId: String(privateCircleId),
      },
      io,
    });
  }
}

async function notifyPrivateCircleVoiceStarted(io, privateCircleId, roomId, hostUserId) {
  const pc = await one(`SELECT title FROM private_circles WHERE id = ? LIMIT 1`, [privateCircleId]);
  if (!pc) return;
  const host = await one(`SELECT display_name FROM users WHERE id = ? LIMIT 1`, [hostUserId]);
  const hostName = host?.display_name ? String(host.display_name).trim().slice(0, 64) : 'Someone';
  const members = await many(
    `SELECT pcm.user_id FROM private_circle_members pcm
      JOIN users u ON u.id = pcm.user_id
     WHERE pcm.private_circle_id = ? AND pcm.user_id <> ? AND u.notify_voice_reminders = 1`,
    [privateCircleId, hostUserId]
  );
  const title = String(pc.title || 'Private Circle');
  const body = `${hostName} started a voice room`;
  for (const m of members) {
    const uid = String(m.user_id);
    await notificationService.createNotification({
      userId: uid,
      kind: 'private_circle_voice',
      title,
      body,
      actorUserId: hostUserId,
    });
  }
  const ids = members.map((m) => String(m.user_id)).filter(Boolean);
  if (ids.length) {
    await pushService.sendPrivateCirclePush({
      userIds: ids,
      title,
      subtitle: 'Voice room',
      body,
      data: {
        scope: 'private_circle_voice',
        privateCircleId: String(privateCircleId),
        roomId: String(roomId),
        chatMode: 'privateCircle',
        targetId: String(privateCircleId),
      },
      io,
    });
  }
}

module.exports = {
  onPrivateCircleChannelMessage,
  notifyPrivateCircleEvent,
  notifyPrivateCircleVoiceStarted,
  privateCircleMetaForChat,
};
