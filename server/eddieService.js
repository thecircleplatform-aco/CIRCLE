const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');
const moderationService = require('./moderationService');

const EDDIE_USER_ID = 'eddie-agent';
const GHOST_USER_ID = 'ghost-agent';
const EDDIE_NAME = 'Eddie';
const GHOST_NAME = 'Ghost';
const MAX_QUERY_CHARS = 2000;
const MAX_RECENT_MESSAGES = 8;
function shouldRenderChart(query) {
  const q = String(query || '').toLowerCase();
  return q.includes('chart') || q.includes('graph') || q.includes('stats') || q.includes('analytics');
}

function wantsSmallChart(query) {
  const q = String(query || '').toLowerCase();
  return q.includes('small chart') || q.includes('mini chart') || q.includes('compact chart');
}

function buildCircleChartBlock(snapshot, opts = {}) {
  const labels = opts.labels || ['Members', 'Voice Rooms', 'Recent Msg'];
  const values = [
    Number(snapshot.memberCount || 0),
    Number(snapshot.activeVoice.length || 0),
    Number(snapshot.recentMessages.length || 0),
  ];
  return `[CHART_JSON]${JSON.stringify({
    title: opts.title || `${snapshot.circle?.title || 'Circle'} Live Metrics`,
    labels,
    values,
    chartType: opts.chartType || 'bar',
    size: opts.size || 'normal',
  })}[/CHART_JSON]`;
}

const UPSTREAM_TIMEOUT_MS = Number(process.env.DEEPSEEK_TIMEOUT_MS || 20000);

function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function parseAgentCommand(rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) return null;
  if (!text.startsWith('/')) return null;
  const [head, ...restParts] = text.split(/\s+/);
  const command = head.toLowerCase();
  if (command !== '/eddie' && command !== '/ghost' && command !== '/ghist') return null;
  return {
    command: command === '/ghist' ? '/ghost' : command,
    query: restParts.join(' ').trim(),
  };
}

function isAgentCommand(rawText) {
  return parseAgentCommand(rawText) != null;
}

async function ensureAgentIdentity(chatId, senderId, senderName) {
  const existing = await one('SELECT id FROM users WHERE id = ? LIMIT 1', [senderId]);
  if (!existing) {
    const now = Date.now();
    await q(
      `INSERT INTO users (id, display_name, created_at)
       VALUES (?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      [senderId, senderName, now]
    );
  }
  await messageService.addMember(chatId, senderId);
}

async function fetchCircleSnapshot(chatId) {
  const dmRow = await one(
    `SELECT chat_id
       FROM private_chats
      WHERE chat_id = ?
      LIMIT 1`,
    [chatId]
  );
  const circle = await one(
    `SELECT id, slug, title, rules_text, member_count
       FROM circles
      WHERE chat_id = ?
      LIMIT 1`,
    [chatId]
  );
  const memberCountRow = await one('SELECT COUNT(*)::bigint AS c FROM chat_members WHERE chat_id = ?', [chatId]);
  const activeVoice = await many(
    `SELECT vr.id, vr.title, vr.started_at, COUNT(vrp.id)::bigint AS participant_count
       FROM voice_rooms vr
       LEFT JOIN voice_room_participants vrp
         ON vrp.room_id = vr.id
        AND vrp.left_at IS NULL
      WHERE vr.chat_id = ?
        AND vr.ended_at IS NULL
      GROUP BY vr.id, vr.title, vr.started_at
      ORDER BY vr.started_at DESC
      LIMIT 3`,
    [chatId]
  );
  const recentMessages = await many(
    `SELECT m.text, m.type, m.created_at, u.display_name
       FROM messages m
       LEFT JOIN users u ON u.id = m.sender_id
      WHERE m.chat_id = ?
        AND m.deleted_at IS NULL
        AND m.sender_id NOT IN (?, ?)
      ORDER BY m.created_at DESC
      LIMIT ?`,
    [chatId, EDDIE_USER_ID, GHOST_USER_ID, MAX_RECENT_MESSAGES]
  );
  return {
    isPrivateDm: Boolean(dmRow),
    circle,
    memberCount: Number(memberCountRow?.c ?? circle?.member_count ?? 0),
    activeVoice: activeVoice.map((r) => ({
      title: String(r.title || 'Voice Room'),
      startedAt: Number(r.started_at || 0),
      participants: Number(r.participant_count || 0),
    })),
    recentMessages: recentMessages
      .reverse()
      .map((r) => ({
        author: String(r.display_name || 'Circle user'),
        type: String(r.type || 'text'),
        text: String(r.text || '').replace(/\s+/g, ' ').trim().slice(0, 180),
      }))
      .filter((r) => r.text.length > 0),
  };
}

function fallbackEddieResponse({ query, requesterName, snapshot }) {
  const scopeName = snapshot.isPrivateDm
    ? 'this private chat'
    : snapshot.circle?.title || 'this circle';
  const voiceLine = snapshot.activeVoice.length
    ? `${snapshot.activeVoice.length} live voice room(s) right now.`
    : 'no live voice rooms right now.';
  const recentHint = snapshot.recentMessages.length
    ? `Latest chat topics are active; ask me for a recap and I can summarize the last ${snapshot.recentMessages.length} messages.`
    : 'Chat is quiet at the moment; ask me to help start a topic.';
  if (!query) {
    return `Hey ${requesterName} - quick update for ${scopeName}: ${snapshot.memberCount} members, ${voiceLine} Ask for recap, trends, or a chart any time. ${recentHint} ${buildCircleChartBlock(snapshot, {
      size: 'small',
    })}`;
  }
  const chartPart = shouldRenderChart(query)
    ? ` ${buildCircleChartBlock(snapshot, {
        size: wantsSmallChart(query) ? 'small' : 'normal',
      })}`
    : '';
  return `${scopeName} right now: ${snapshot.memberCount} members and ${voiceLine} For "${query}", I can give a recap, next steps, or a deeper breakdown.${chartPart}`;
}

function fallbackGhostResponse({ query, requesterName, snapshot, reportId }) {
  const scopeName = snapshot.isPrivateDm
    ? 'this private chat'
    : snapshot.circle?.title || 'this circle';
  if (reportId) {
    return `ALERT ACKNOWLEDGED, ${requesterName}. Your security report has been filed as ${reportId}. I will keep monitoring ${scopeName} and route this to moderation review.`;
  }
  if (!query) {
    return `SECURITY ONLINE. I am Ghost for ${scopeName}. Commands: /ghost report <details> to file an incident, /ghost poll <question | option1 | option2> to create a poll draft, or /ghost status for current security posture.`;
  }
  if (query.toLowerCase().startsWith('poll ')) {
    const pollSpec = query.slice(5).trim();
    const parts = pollSpec.split('|').map((p) => p.trim()).filter(Boolean);
    const question = parts[0] || 'Security check poll';
    const options = parts.slice(1, 5);
    const finalOptions = options.length >= 2 ? options : ['Safe', 'Needs review'];
    const lines = finalOptions.map((opt, idx) => `${idx + 1}. ${opt}`).join('\n');
    return `GHOST POLL DRAFT\nQuestion: ${question}\n${lines}\nReply with your choice number in chat.`;
  }
  if (query.toLowerCase() === 'status') {
    return `Security status: monitoring ${scopeName}. Members: ${snapshot.memberCount}. Active voice rooms: ${snapshot.activeVoice.length}. Use /ghost report <details> for escalation. ${buildCircleChartBlock(snapshot, {
      title: `${scopeName} Security Mix`,
      chartType: 'pie',
      size: 'small',
      labels: ['Members', 'Voice', 'Recent'],
    })}`;
  }
  if (shouldRenderChart(query)) {
    return `Security analytics for ${scopeName}: ${buildCircleChartBlock(snapshot, {
      title: `${scopeName} Threat Surface`,
      chartType: 'pie',
      size: 'small',
      labels: ['Members', 'Voice', 'Recent'],
    })}`;
  }
  return `Got it. If this is an incident, use /ghost report <details> and I will file it to moderation tracking immediately.`;
}

async function maybeCreateGhostReport({ requesterUserId, chatId, query }) {
  if (!query.toLowerCase().startsWith('report ')) return null;
  const details = query.slice(7).trim();
  if (!details) return null;
  try {
    const reportId = await moderationService.createReport({
      reporterUserId: requesterUserId,
      targetType: 'message',
      targetId: `chat:${chatId}`,
      reason: 'ghost_security_report',
      details,
    });
    return reportId;
  } catch {
    return null;
  }
}

async function requestAgentModel({ command, query, requesterName, snapshot }) {
  const key = sanitizeDeepSeekApiKey(process.env.DEEPSEEK_API_KEY);
  if (!key) return null;

  const model = process.env.DEEPSEEK_COMPANION_MODEL?.trim() || 'deepseek-chat';
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPSTREAM_TIMEOUT_MS);
  const promptQuery = (
    query || (command === '/eddie' ? 'Give me a useful live update and greeting.' : 'Give me security status.')
  ).slice(0, MAX_QUERY_CHARS);
  try {
    const systemPrompt =
      command === '/ghost'
        ? 'You are Ghost, a security + moderation companion for Circle communities. Sound direct and human, not robotic. Avoid repeating your own name. Never invent data. If analytics/chart is requested, append one CHART block in this exact format: [CHART_JSON]{"title":"...","labels":["A","B","C"],"values":[1,2,3],"chartType":"pie","size":"small"}[/CHART_JSON]'
        : 'You are Eddie, a natural companion for Circle communities. Sound human and conversational. Do not repeatedly introduce yourself or repeat the user name every turn. Never invent data. If analytics/chart is requested, append one CHART block in this exact format: [CHART_JSON]{"title":"...","labels":["A","B","C"],"values":[1,2,3],"chartType":"bar","size":"normal"}[/CHART_JSON]';
    const userPrompt = JSON.stringify(
      {
        agent: command === '/ghost' ? 'ghost' : 'eddie',
        requesterName,
        command: promptQuery,
        circle: snapshot.circle
          ? {
              id: snapshot.circle.id,
              slug: snapshot.circle.slug,
              title: snapshot.circle.title,
              memberCount: snapshot.memberCount,
              rulesText: snapshot.circle.rules_text || null,
            }
          : null,
        activeVoiceRooms: snapshot.activeVoice,
        recentMessages: snapshot.recentMessages,
        outputRules: [
          '2-5 sentences max',
          'Reference live circle context naturally',
          snapshot.isPrivateDm
            ? 'When this is a private 1:1 chat, phrase responses for two-person context instead of community broadcast language'
            : 'Use community-aware language for circle chats',
          'If command is empty, greet naturally and suggest useful commands',
          'If data is missing, say so plainly',
          'Do not begin every message with your agent name',
        ],
      },
      null,
      2
    );
    const res = await fetch('https://api.deepseek.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${key}`,
      },
      signal: controller.signal,
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      return null;
    }
    const data = await res.json();
    const out = data?.choices?.[0]?.message?.content;
    if (typeof out !== 'string') return null;
    const clean = out.replace(/\s+/g, ' ').trim().slice(0, 3500);
    return clean || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

async function buildAndCreateReply({ chatId, requesterUserId, commandText, replyToMessageId }) {
  const parsed = parseAgentCommand(commandText);
  if (parsed == null) return null;
  const isGhost = parsed.command === '/ghost';
  const senderId = isGhost ? GHOST_USER_ID : EDDIE_USER_ID;
  const senderName = isGhost ? GHOST_NAME : EDDIE_NAME;
  await ensureAgentIdentity(chatId, senderId, senderName);

  const requester = await one('SELECT display_name FROM users WHERE id = ? LIMIT 1', [requesterUserId]);
  const requesterName = String(requester?.display_name || 'friend').trim() || 'friend';
  const snapshot = await fetchCircleSnapshot(chatId);
  const reportId = isGhost
    ? await maybeCreateGhostReport({ requesterUserId, chatId, query: parsed.query })
    : null;
  const aiText = await requestAgentModel({
    command: parsed.command,
    query: parsed.query,
    requesterName,
    snapshot,
  });
  let text =
    aiText ||
    (isGhost
      ? fallbackGhostResponse({
          query: parsed.query,
          requesterName,
          snapshot,
          reportId,
        })
      : fallbackEddieResponse({
          query: parsed.query,
          requesterName,
          snapshot,
        }));
  if (!isGhost && shouldRenderChart(parsed.query) && !text.includes('[CHART_JSON]')) {
    text = `${text} ${buildCircleChartBlock(snapshot)}`.trim();
  }

  return messageService.createMessage({
    chatId,
    senderId,
    body: {
      type: 'text',
      text,
      clientUploadId: `${isGhost ? 'ghost' : 'eddie'}-${crypto.randomUUID()}`,
      ...(replyToMessageId ? { replyToMessageId } : {}),
    },
  });
}

module.exports = {
  EDDIE_USER_ID,
  GHOST_USER_ID,
  isAgentCommand,
  parseAgentCommand,
  buildAndCreateReply,
};
