'use strict';

const crypto = require('crypto');
const { one, q } = require('./db');
const messageService = require('./messageService');
const eddieService = require('./eddieService');
const aiSupportAssistantService = require('./aiSupportAssistantService');

const EDDIE_USER_ID = 'eddie-agent';
const GHOST_USER_ID = 'ghost-agent';
const AI_SUPPORT_USER_ID = 'ai-support-agent';

const ASSISTANT_TARGETS = {
  rivenn: 'rivenn',
  'rivenn-ai': 'rivenn',
  rivenn_ai: 'rivenn',
  'ai-support': 'ai_support',
  'ai-support-247': 'ai_support',
  ai_support: 'ai_support',
  'circle-ai-support': 'ai_support',
  ghost: 'ghost_security',
  'ghost-security': 'ghost_security',
  ghost_security: 'ghost_security',
};

const ASSISTANT_META = {
  rivenn: {
    kind: 'rivenn',
    agentUserId: EDDIE_USER_ID,
    agentName: 'Rivenn',
    title: 'Rivenn AI Chat',
    welcome:
      "I'm Rivenn — your Circle AI coach. Ask me for help with messages, ideas, plans, or anything on your mind. I know your profile and can see your recent Circle activity when useful.",
  },
  ai_support: {
    kind: 'ai_support',
    agentUserId: AI_SUPPORT_USER_ID,
    agentName: 'Circle AI Support',
    title: 'AI Support 24/7',
    welcome:
      "Circle AI Support here — 24/7. I know your account settings and can help with features, troubleshooting, and how-to. For billing or staff issues I'll point you to live support.",
  },
  ghost_security: {
    kind: 'ghost_security',
    agentUserId: GHOST_USER_ID,
    agentName: 'Ghost',
    title: 'Ghost Security',
    welcome:
      "Ghost Security channel — ask about safe chats, privacy settings, suspicious links, and how Circle protects your messages.",
  },
};

function now() {
  return Date.now();
}

function normalizeTarget(raw) {
  const key = String(raw || '')
    .trim()
    .toLowerCase();
  return ASSISTANT_TARGETS[key] || null;
}

async function ensureAssistantSchema() {
  await q(`
    CREATE TABLE IF NOT EXISTS user_ai_assistant_chats (
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL,
      chat_id TEXT NOT NULL REFERENCES chats(id) ON DELETE CASCADE,
      created_at BIGINT NOT NULL,
      PRIMARY KEY (user_id, kind)
    )
  `);
  await q(
    `CREATE INDEX IF NOT EXISTS idx_user_ai_assistant_chats_chat ON user_ai_assistant_chats (chat_id)`
  );
}

async function ensureSupportAgentIdentity() {
  const existing = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [AI_SUPPORT_USER_ID]);
  if (existing) return;
  const t = now();
  await q(
    `INSERT INTO users (id, display_name, created_at, is_verified, bio, profile_completed, onboarding_completed, account_status)
     VALUES (?, ?, ?, 1, ?, 1, 1, 'active')
     ON CONFLICT (id) DO NOTHING`,
    [
      AI_SUPPORT_USER_ID,
      ASSISTANT_META.ai_support.agentName,
      t,
      'Official Circle AI Support assistant.',
    ]
  );
}

async function seedWelcomeMessage(chatId, agentUserId, agentName, text) {
  const existing = await one(`SELECT id FROM messages WHERE chat_id = ? LIMIT 1`, [chatId]);
  if (existing) return;
  if (agentUserId === AI_SUPPORT_USER_ID) {
    await ensureSupportAgentIdentity();
  } else {
    const row = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [agentUserId]);
    if (!row) {
      await q(
        `INSERT INTO users (id, display_name, created_at) VALUES (?, ?, ?) ON CONFLICT (id) DO NOTHING`,
        [agentUserId, agentName, now()]
      );
    }
  }
  await messageService.addMember(chatId, agentUserId);
  await messageService.createMessage({
    chatId,
    senderId: agentUserId,
    body: {
      type: 'text',
      text,
      clientUploadId: `ai-welcome-${crypto.randomUUID()}`,
    },
  });
}

async function ensureAssistantChat(userId, targetRaw) {
  await ensureAssistantSchema();
  const kind = normalizeTarget(targetRaw);
  if (!kind) {
    const err = new Error('bad_assistant_target');
    err.code = 'BAD_REQUEST';
    throw err;
  }
  const meta = ASSISTANT_META[kind];
  const uid = String(userId || '').trim();
  if (!uid) {
    const err = new Error('unauthorized');
    err.code = 'UNAUTHORIZED';
    throw err;
  }

  const existing = await one(
    `SELECT chat_id FROM user_ai_assistant_chats WHERE user_id = ? AND kind = ? LIMIT 1`,
    [uid, kind]
  );
  if (existing?.chat_id) {
    return {
      chatId: String(existing.chat_id),
      kind,
      targetId: targetRaw,
      peerUserId: meta.agentUserId,
      peerDisplayName: meta.title,
      title: meta.title,
    };
  }

  const chatId = `ai-${kind}-${crypto.randomUUID()}`;
  const t = now();
  await q('INSERT INTO chats (id, title, created_at) VALUES (?, ?, ?)', [chatId, meta.title, t]);
  await messageService.addMember(chatId, uid);
  if (meta.agentUserId === AI_SUPPORT_USER_ID) {
    await ensureSupportAgentIdentity();
  }
  await messageService.addMember(chatId, meta.agentUserId);
  await q(
    `INSERT INTO user_ai_assistant_chats (user_id, kind, chat_id, created_at) VALUES (?, ?, ?, ?)`,
    [uid, kind, chatId, t]
  );
  await seedWelcomeMessage(chatId, meta.agentUserId, meta.agentName, meta.welcome);

  return {
    chatId,
    kind,
    targetId: targetRaw,
    peerUserId: meta.agentUserId,
    peerDisplayName: meta.title,
    title: meta.title,
  };
}

async function getKindForChat(chatId) {
  await ensureAssistantSchema();
  const row = await one(`SELECT kind FROM user_ai_assistant_chats WHERE chat_id = ? LIMIT 1`, [
    String(chatId || ''),
  ]);
  return row?.kind ? String(row.kind) : null;
}

async function buildSupportHistory(chatId, viewerUserId) {
  const payloads = await messageService.listMessages(chatId, {
    limit: 24,
    viewerUserId,
  });
  const hist = [];
  for (const m of payloads) {
    if (m.kind !== 'text') continue;
    const text = String(m.text || '').trim();
    if (!text) continue;
    const isUser = String(m.senderId) === String(viewerUserId);
    hist.push({ role: isUser ? 'user' : 'assistant', text });
  }
  return hist.slice(-24);
}

async function createAssistantReply({ chatId, requesterUserId, query }) {
  const kind = await getKindForChat(chatId);
  if (!kind) return null;
  const qtext = String(query || '').trim();
  if (!qtext) return null;

  if (kind === 'rivenn') {
    return eddieService.createEddieCoachReply({
      chatId,
      requesterUserId,
      query: qtext,
      replyToMessageId: null,
      publicThreadReply: true,
    });
  }

  if (kind === 'ghost_security') {
    return eddieService.createGhostThreadReply({
      chatId,
      requesterUserId,
      query: qtext,
      replyToMessageId: null,
    });
  }

  if (kind === 'ai_support') {
    const history = await buildSupportHistory(chatId, requesterUserId);
    const out = await aiSupportAssistantService.supportAssistantRespond(requesterUserId, {
      history,
      message: qtext,
    });
    const text =
      typeof out === 'string' ? out.trim() : typeof out?.text === 'string' ? out.text.trim() : '';
    if (!text) return null;
    await ensureSupportAgentIdentity();
    await messageService.addMember(chatId, AI_SUPPORT_USER_ID);
    return messageService.createMessage({
      chatId,
      senderId: AI_SUPPORT_USER_ID,
      body: {
        type: 'text',
        text,
        clientUploadId: `ai-support-${crypto.randomUUID()}`,
      },
    });
  }

  return null;
}

function isAiAssistantChatId(chatId) {
  return typeof chatId === 'string' && chatId.startsWith('ai-');
}

module.exports = {
  ensureAssistantSchema,
  normalizeTarget,
  ensureAssistantChat,
  getKindForChat,
  createAssistantReply,
  isAiAssistantChatId,
  ASSISTANT_META,
};
