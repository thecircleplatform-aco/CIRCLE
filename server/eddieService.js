const crypto = require('crypto');
const { one, many, q } = require('./db');
const messageService = require('./messageService');
const moderationService = require('./moderationService');
const adminService = require('./adminService');
const { fetchCrewRosterLinesForAgent, crewPromptBlock, CIRCLE_FOUNDER_AI_RULES } = require('./circleCrewDefaults');

const EDDIE_USER_ID = 'eddie-agent';
const GHOST_USER_ID = 'ghost-agent';
const RIVENN_NAME = 'Rivenn';
const EDDIE_NAME = RIVENN_NAME;
const GHOST_NAME = 'Ghost';
const MAX_QUERY_CHARS = 2000;
const MAX_RECENT_MESSAGES = 8;
const MAX_COACH_MESSAGES = 100;
const MAX_COACH_QUERY_CHARS = 1200;
const MAX_COACH_LINE_CHARS = 360;
function shouldRenderChart(query) {
  const q = String(query || '').toLowerCase();
  return q.includes('chart') || q.includes('graph') || q.includes('stats') || q.includes('analytics');
}

function wantsSmallChart(query) {
  const q = String(query || '').toLowerCase();
  return q.includes('small chart') || q.includes('mini chart') || q.includes('compact chart');
}

const DEFAULT_EDDIE_AGENT_SYSTEM =
  'You are Rivenn, the in-app AI coach for Circle — a natural companion, not the founder. Sound human and conversational. Do not repeatedly introduce yourself or repeat the user name every turn. Never invent data. ' +
  CIRCLE_FOUNDER_AI_RULES +
  ' When users ask about the team, use only the official Crew roster in context.';
const DEFAULT_GHOST_AGENT_SYSTEM =
  'You are Ghost, a security + moderation companion for Circle communities. Sound direct and human, not robotic. Avoid repeating your own name. Never invent data.';
const CHART_SUFFIX_EDDIE =
  ' If analytics/chart is requested, append one CHART block in this exact format: [CHART_JSON]{"title":"...","labels":["A","B","C"],"values":[1,2,3],"chartType":"bar","size":"normal"}[/CHART_JSON]';
const CHART_SUFFIX_GHOST =
  ' If analytics/chart is requested, append one CHART block in this exact format: [CHART_JSON]{"title":"...","labels":["A","B","C"],"values":[1,2,3],"chartType":"pie","size":"small"}[/CHART_JSON]';

async function resolveAgentSystemPrompt(command) {
  const isGhost = command === '/ghost';
  const key = isGhost ? 'agent.ghostSystemPrompt' : 'agent.eddieSystemPrompt';
  const custom = await adminService.getConfig(key, '');
  const trimmed = typeof custom === 'string' ? custom.trim() : '';
  if (trimmed) {
    if (trimmed.includes('CHART_JSON')) return trimmed;
    return `${trimmed}${isGhost ? CHART_SUFFIX_GHOST : CHART_SUFFIX_EDDIE}`;
  }
  return isGhost ? `${DEFAULT_GHOST_AGENT_SYSTEM}${CHART_SUFFIX_GHOST}` : `${DEFAULT_EDDIE_AGENT_SYSTEM}${CHART_SUFFIX_EDDIE}`;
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

const { getServerEnv } = require('./envConfig');

function sanitizeDeepSeekApiKey(raw) {
  if (raw == null) return '';
  let s = String(raw).trim();
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function isRivennSlashCommand(command) {
  const c = String(command || '').toLowerCase();
  return c === '/rivenn' || c === '/eddie';
}

function parseAgentCommand(rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) return null;
  if (!text.startsWith('/')) return null;
  const [head, ...restParts] = text.split(/\s+/);
  const command = head.toLowerCase();
  if (command === '/ghist') {
    return { command: '/ghost', query: restParts.join(' ').trim() };
  }
  if (isRivennSlashCommand(command)) {
    return { command: '/rivenn', query: restParts.join(' ').trim() };
  }
  if (command === '/ghost') {
    return { command: '/ghost', query: restParts.join(' ').trim() };
  }
  return null;
}

function isAgentCommand(rawText) {
  return parseAgentCommand(rawText) != null;
}

function extractEddieNaturalQuery(rawText) {
  const text = String(rawText || '').trim();
  let q = text.replace(/\b(?:eddie|rivenn)\b/gi, ' ').replace(/\s+/g, ' ').trim();
  q = q.replace(/^(hey|hi|yo|sup|hello|okay|ok|hiya|howdy)[,!.\s]*/i, '').trim();
  if (!q) return text.slice(0, MAX_QUERY_CHARS) || 'Continue this thread naturally.';
  return q.slice(0, MAX_QUERY_CHARS);
}

/** Strip bot-style openers so thread replies feel like a normal person. */
function humanizeEddieThreadReply(raw) {
  let s = String(raw || '').replace(/\r\n/g, '\n').trim();
  if (!s) return s;
  for (let i = 0; i < 3; i++) {
    const next = s
      .replace(
        /^(hey|hi|hello|yo|sup|hiya|howdy|okay|ok)[,!.\s]+(\w+[,!.\s]+)?/i,
        ''
      )
      .replace(/^(?:eddie|rivenn|friend|there)[,!.\s]+/i, '')
      .trim();
    if (next === s) break;
    s = next;
  }
  return s || String(raw).trim();
}

function fallbackThreadResponse({ query, snapshot, transcriptLines }) {
  const tail = transcriptLines.slice(-3).join(' ');
  if (tail.length > 0) {
    return `Makes sense — from what people said here, I'd keep it short and ask one clear follow-up about "${String(query || 'that').slice(0, 80)}".`;
  }
  const scope = snapshot.circle?.title || 'this circle';
  return `Still getting context in ${scope} — what part of "${String(query || 'this').slice(0, 60)}" do you want to dig into first?`;
}

/** Natural "hey Rivenn" / "rivenn what's up" — not slash commands. */
function parseEddieNaturalMention(rawText) {
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text || !/\b(?:eddie|rivenn)\b/i.test(text)) return null;
  if (/^\s*\/(?:ghost|ghist|eddie|rivenn)\b/i.test(text)) return null;
  return { command: '/rivenn', query: extractEddieNaturalQuery(text) };
}

/**
 * When to invoke Eddie/Ghost after a text message.
 * @returns {{ command: '/rivenn'|'/ghost', query: string, mode: 'slash'|'coach'|'agent' } | null}
 */
function resolveAgentInvoke(rawText, opts = {}) {
  if (isDiscussionOpenCommand(rawText)) return null;
  const slash = parseAgentCommand(rawText);
  if (slash) {
    if (isRivennSlashCommand(slash.command) && /open(?:\s+a)?\s+discussion\b/i.test(slash.query)) {
      return null;
    }
    const mode =
      slash.command === '/ghost'
        ? opts.threadParentIsGhost
          ? 'thread'
          : 'agent'
        : opts.threadParentIsEddie
          ? 'thread'
          : 'agent';
    return { ...slash, mode };
  }
  const { threadParentIsEddie = false, threadParentIsGhost = false, allowNaturalMention = true } = opts;
  const text = typeof rawText === 'string' ? rawText.trim() : '';
  if (!text) return null;
  /** Any reply in a Ghost comment thread gets a private Ghost follow-up (no /ghost needed). */
  if (threadParentIsGhost) {
    return { command: '/ghost', query: text, mode: 'thread' };
  }
  /** Any reply in a Rivenn comment thread gets a public Rivenn follow-up (no /Rivenn needed). */
  if (threadParentIsEddie) {
    const natural = parseEddieNaturalMention(rawText);
    return { command: '/rivenn', query: natural ? natural.query : text, mode: 'thread' };
  }
  const natural = parseEddieNaturalMention(rawText);
  if (!natural) return null;
  if (allowNaturalMention) return { ...natural, mode: 'coach' };
  return null;
}

function isEddieSenderRow(row) {
  if (!row) return false;
  if (String(row.sender_id || '').trim() === EDDIE_USER_ID) return true;
  const name = String(row.display_name || row.sender_display_name || '').toLowerCase();
  return (/\beddie\b/.test(name) || /\brivenn\b/.test(name)) && !/\bghost\b/.test(name);
}

function isGhostSenderRow(row) {
  if (!row) return false;
  if (String(row.sender_id || '').trim() === GHOST_USER_ID) return true;
  const name = String(row.display_name || row.sender_display_name || '').toLowerCase();
  return /\bghost\b/.test(name);
}

function isAgentInvoke(rawText, opts = {}) {
  return resolveAgentInvoke(rawText, opts) != null;
}

function isDiscussionOpenCommand(rawText) {
  return /\/(?:eddie|rivenn)\s+open(?:\s+a)?\s+discussion\b/i.test(String(rawText || '').trim());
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

function coachLineFromPayload(m) {
  const sid = typeof m.senderId === 'string' ? m.senderId : '';
  if (sid === EDDIE_USER_ID || sid === GHOST_USER_ID) return null;
  const author = String(m.senderDisplayName || 'Member').trim() || 'Member';
  if (m.kind === 'text') {
    if (m.ghostContentHidden) return `${author}: [security note — hidden for privacy]`;
    const t = String(m.text || '')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, MAX_COACH_LINE_CHARS);
    if (!t) return null;
    return `${author}: ${t}`;
  }
  if (m.kind === 'poll') {
    const q = String(m.poll?.question || 'Poll').trim().slice(0, 160);
    return `${author}: [poll] ${q}`;
  }
  if (m.kind === 'voice') {
    const tr = typeof m.voiceTranscript === 'string' ? m.voiceTranscript.trim() : '';
    return `${author}: ${tr ? `[voice] ${tr.slice(0, MAX_COACH_LINE_CHARS)}` : '[voice message]'}`;
  }
  if (m.kind === 'image') return `${author}: [photo]`;
  if (m.kind === 'video') return `${author}: [video]`;
  return null;
}

async function fetchCoachTranscriptLines(chatId, viewerUserId) {
  const payloads = await messageService.listMessages(chatId, {
    limit: MAX_COACH_MESSAGES,
    viewerUserId,
  });
  const lines = [];
  for (const m of payloads) {
    const line = coachLineFromPayload(m);
    if (line) lines.push(line);
  }
  return lines;
}

/** How many of the user's most-recently-active chats to scan in global mode. */
const MAX_GLOBAL_CHATS = 12;
/** Per-chat message cap in global mode (keeps the prompt bounded). */
const MAX_GLOBAL_MESSAGES_PER_CHAT = 24;

/**
 * Global-mode transcript: a labelled digest across the user's most active
 * chats, so Rivenn can reason about the person's whole activity — not just the
 * current conversation. Each block is prefixed with the chat's name.
 */
async function fetchGlobalCoachTranscriptLines(viewerUserId) {
  let chats = [];
  try {
    chats = await many(
      `SELECT cm.chat_id AS chat_id,
              COALESCE(
                (SELECT c.title FROM circles c WHERE c.chat_id = cm.chat_id LIMIT 1),
                (SELECT g.title FROM user_groups g WHERE g.chat_id = cm.chat_id LIMIT 1),
                'Chat'
              ) AS title,
              (SELECT MAX(m.created_at) FROM messages m
                 WHERE m.chat_id = cm.chat_id AND m.deleted_at IS NULL) AS last_at
         FROM chat_members cm
        WHERE cm.user_id = ?
        ORDER BY last_at DESC NULLS LAST
        LIMIT ?`,
      [viewerUserId, MAX_GLOBAL_CHATS]
    );
  } catch (e) {
    console.warn('[rivenn global chats]', e instanceof Error ? e.message : e);
    return [];
  }

  const blocks = [];
  for (const row of chats) {
    const cid = String(row.chat_id || '').trim();
    if (!cid) continue;
    let payloads = [];
    try {
      payloads = await messageService.listMessages(cid, {
        limit: MAX_GLOBAL_MESSAGES_PER_CHAT,
        viewerUserId,
      });
    } catch {
      continue;
    }
    const lines = [];
    for (const m of payloads) {
      const line = coachLineFromPayload(m);
      if (line) lines.push(line);
    }
    if (!lines.length) continue;
    const title = String(row.title || 'Chat').trim() || 'Chat';
    blocks.push(`=== ${title} ===\n${lines.join('\n')}`);
  }
  return blocks;
}

async function loadEddieCrewContext() {
  try {
    const lines = await fetchCrewRosterLinesForAgent();
    return crewPromptBlock(lines);
  } catch (e) {
    console.warn('[eddie crew]', e instanceof Error ? e.message : e);
    return crewPromptBlock([]);
  }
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

function normalizeCoachModelText(raw) {
  if (typeof raw !== 'string') return '';
  let s = raw.replace(/\r\n/g, '\n').trim();
  s = s.split('\n').map((line) => line.replace(/[ \t]{2,}/g, ' ').trimEnd()).join('\n');
  // Drop broken trailing markdown so the UI does not end on "**…"
  s = s.replace(/\*\*+\s*$/, '').replace(/\*+\s*$/, '');
  if (s.length > 4500) s = `${s.slice(0, 4497)}…`;
  return s.trim();
}

function sanitizePriorTurns(priorTurns) {
  if (!Array.isArray(priorTurns)) return [];
  const out = [];
  for (const t of priorTurns.slice(-8)) {
    const role = t && (t.role === 'assistant' ? 'assistant' : 'user');
    const content = t && typeof t.text === 'string' ? t.text.trim().slice(0, 1200) : '';
    if (!content) continue;
    out.push({ role, content });
  }
  return out;
}

async function requestEddieCoachModel({
  query,
  requesterName,
  snapshot,
  transcriptLines,
  crewContext,
  mode = 'private',
  priorTurns = [],
}) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) return null;

  const isGlobal = mode === 'global';
  const model = ds.companionModel;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ds.timeoutMs);
  const promptQuery = query.slice(0, MAX_COACH_QUERY_CHARS);
  const transcriptBlock = transcriptLines.length
    ? transcriptLines.join('\n')
    : isGlobal
      ? '(no recent activity across your chats yet)'
      : '(no recent messages in this excerpt)';
  try {
    const crew = crewContext || (await loadEddieCrewContext());
    const memoryLine = isGlobal
      ? 'You are in GLOBAL memory mode: you can see a digest across several of this person\'s chats (each block is labelled with the chat name). Use the fuller picture of who they talk to and how.'
      : 'You are in PRIVATE memory mode: you only see THIS one conversation. Do not reference other chats or claim knowledge of them.';
    const systemPrompt =
      'You are Rivenn — a sharp, easy-going companion who helps one person navigate their chats. ' +
      'Talk like a real, well-built assistant: casual, natural, and human. Never announce yourself, never say "As Rivenn" or "I am an AI", and do not restate the user\'s name every reply. Just talk. ' +
      memoryLine +
      '\nStyle: plain text only (no markdown headings or #). Short paragraphs; you may use quick numbered lists. Lead with the actual answer, keep it tight, finish your sentences. ' +
      'Never invent facts or names not in the transcript or the Circle Crew roster. ' +
      CIRCLE_FOUNDER_AI_RULES +
      ' If earlier chat history wrongly names other founders or wrongly calls the user the builder, ignore that. ' +
      'If minors or safety are involved, be cautious and age-appropriate. Do not emit CHART_JSON. Keep it under ~220 words unless they ask for more.';
    const userPrompt = JSON.stringify(
      {
        mode: isGlobal ? 'coach_global' : 'coach_private',
        userQuestion: promptQuery,
        circleCrew: crew,
        circle: snapshot.circle
          ? {
              id: snapshot.circle.id,
              slug: snapshot.circle.slug,
              title: snapshot.circle.title,
              memberCount: snapshot.memberCount,
            }
          : null,
        isPrivateDm: snapshot.isPrivateDm,
        activeVoiceRooms: snapshot.activeVoice,
        transcript: transcriptBlock,
        outputRules: [
          'Lead with the direct answer in a natural voice',
          'Then a couple of short lines or a numbered list if useful',
          'When suggesting wording, put the exact text in double quotes on its own line',
          'No greetings, no self-introductions, no "As Rivenn"',
          'Never call the user the founder or "him" because their display name matches Nikil/Rivenn',
          'Refuse unsafe requests briefly and redirect to healthy communication',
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
        temperature: 0.5,
        max_tokens: 900,
        messages: [
          { role: 'system', content: systemPrompt },
          ...sanitizePriorTurns(priorTurns),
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
    const clean = normalizeCoachModelText(out);
    return clean || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

function fallbackCoachResponse({ query, requesterName, snapshot, transcriptLines }) {
  const scope = snapshot.isPrivateDm
    ? 'this private chat'
    : snapshot.circle?.title || 'this circle';
  const tail = transcriptLines.slice(-4).join(' ');
  if (!transcriptLines.length) {
    return `Hey ${requesterName} — I don’t have enough recent messages in ${scope} yet to coach from. Try sending a hello, or ask me again after a few exchanges.`;
  }
  if (!query) {
    return `${requesterName}, I’m here in ${scope}. Ask me what to say next, for a quick recap, or how to reply to the latest message.`;
  }
  return `I’m running without live AI right now, ${requesterName}, but from the latest lines in ${scope} (“${tail.slice(0, 220)}${tail.length > 220 ? '…' : ''}”), try acknowledging what they said and asking one short follow-up that moves the topic forward.`;
}

async function requestAgentModel({ command, query, requesterName, snapshot, crewContext }) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) return null;

  const model = ds.companionModel;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ds.timeoutMs);
  const promptQuery = (
    query || (isRivennSlashCommand(command) ? 'Give me a useful live update and greeting.' : 'Give me security status.')
  ).slice(0, MAX_QUERY_CHARS);
  try {
    const crew = crewContext || (await loadEddieCrewContext());
    const systemPrompt = await resolveAgentSystemPrompt(command);
    const userPrompt = JSON.stringify(
      {
        agent: command === '/ghost' ? 'ghost' : 'eddie',
        requesterName,
        command: promptQuery,
        circleCrew: crew,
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

async function coachEddieInChat({ chatId, requesterUserId, query, mode = 'private', priorTurns = [] }) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q) {
    return { text: '' };
  }
  if (q.length > MAX_COACH_QUERY_CHARS) {
    return { text: 'Your question is too long. Please shorten it and try again.' };
  }
  const coachMode = mode === 'global' ? 'global' : 'private';
  const requester = await one('SELECT display_name FROM users WHERE id = ? LIMIT 1', [requesterUserId]);
  const requesterName = String(requester?.display_name || 'friend').trim() || 'friend';
  const [snapshot, transcriptLines, crewContext] = await Promise.all([
    fetchCircleSnapshot(chatId),
    coachMode === 'global'
      ? fetchGlobalCoachTranscriptLines(requesterUserId)
      : fetchCoachTranscriptLines(chatId, requesterUserId),
    loadEddieCrewContext(),
  ]);
  const aiText = await requestEddieCoachModel({
    query: q,
    requesterName,
    snapshot,
    transcriptLines,
    crewContext,
    mode: coachMode,
    priorTurns,
  });
  const text =
    aiText ||
    fallbackCoachResponse({
      query: q,
      requesterName,
      snapshot,
      transcriptLines,
    });
  return { text };
}

async function requestEddieThreadModel({ query, requesterName, snapshot, transcriptLines, crewContext }) {
  const ds = getServerEnv().deepseek;
  const key = sanitizeDeepSeekApiKey(ds.apiKey);
  if (!key) return null;

  const model = ds.companionModel;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ds.timeoutMs);
  const transcriptBlock = transcriptLines.length
    ? transcriptLines.join('\n')
    : '(thread just started)';
  try {
    const crew = crewContext || (await loadEddieCrewContext());
    const systemPrompt =
      'You are Rivenn in a public comment thread under one of your posts. Reply like a real person in chat: warm, direct, and specific. ' +
      'Never open with "Hey", "Hi", "Hello", or the user\'s name. Do not introduce yourself. No markdown. 1-4 short sentences unless they asked for detail. ' +
      CIRCLE_FOUNDER_AI_RULES;
    const userPrompt = JSON.stringify(
      {
        mode: 'thread_comment',
        requesterName,
        userMessage: query.slice(0, MAX_COACH_QUERY_CHARS),
        circleCrew: crew,
        circle: snapshot.circle
          ? { title: snapshot.circle.title, memberCount: snapshot.memberCount }
          : null,
        threadTranscript: transcriptBlock,
        outputRules: [
          'Answer the latest message directly',
          'No greeting lines or "Hey {name}"',
          'Sound like a teammate, not a bot',
          'If unsure, ask one short clarifying question',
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
        temperature: 0.55,
        max_tokens: 500,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) return null;
    const data = await res.json();
    const out = data?.choices?.[0]?.message?.content;
    if (typeof out !== 'string') return null;
    return humanizeEddieThreadReply(normalizeCoachModelText(out)) || null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Public reply in a Telegram-style Eddie comment thread (visible to everyone in the thread). */
async function createEddieThreadReply({ chatId, requesterUserId, query, replyToMessageId }) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q) return null;
  await ensureAgentIdentity(chatId, EDDIE_USER_ID, EDDIE_NAME);
  const requester = await one('SELECT display_name FROM users WHERE id = ? LIMIT 1', [requesterUserId]);
  const requesterName = String(requester?.display_name || 'friend').trim() || 'friend';
  const [snapshot, transcriptLines, crewContext] = await Promise.all([
    fetchCircleSnapshot(chatId),
    fetchCoachTranscriptLines(chatId, requesterUserId),
    loadEddieCrewContext(),
  ]);
  const aiText = await requestEddieThreadModel({
    query: q,
    requesterName,
    snapshot,
    transcriptLines,
    crewContext,
  });
  let text =
    aiText ||
    humanizeEddieThreadReply(
      fallbackThreadResponse({
        query: q,
        snapshot,
        transcriptLines,
      })
    ) ||
    humanizeEddieThreadReply(
      fallbackCoachResponse({
        query: q,
        requesterName,
        snapshot,
        transcriptLines,
      })
    );
  text = String(text || '').trim();
  if (!text) return null;
  return messageService.createMessage({
    chatId,
    senderId: EDDIE_USER_ID,
    body: {
      type: 'text',
      text,
      clientUploadId: `eddie-thread-${crypto.randomUUID()}`,
      ...(replyToMessageId
        ? { threadAnchorMessageId: replyToMessageId, replyToMessageId }
        : {}),
    },
  });
}

/** Private reply in a Ghost comment thread (visible only to the requester unless toggled public). */
async function createGhostThreadReply({ chatId, requesterUserId, query, replyToMessageId }) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q) return null;
  await ensureAgentIdentity(chatId, GHOST_USER_ID, GHOST_NAME);
  const requester = await one('SELECT display_name FROM users WHERE id = ? LIMIT 1', [requesterUserId]);
  const requesterName = String(requester?.display_name || 'friend').trim() || 'friend';
  const [snapshot, crewContext] = await Promise.all([
    fetchCircleSnapshot(chatId),
    loadEddieCrewContext(),
  ]);
  const aiText = await requestAgentModel({
    command: '/ghost',
    query: q,
    requesterName,
    snapshot,
    crewContext,
  });
  let text =
    aiText ||
    fallbackGhostResponse({
      query: q,
      requesterName,
      snapshot,
      reportId: null,
    });
  text = String(text || '').trim();
  if (!text) return null;
  return messageService.createMessage({
    chatId,
    senderId: GHOST_USER_ID,
    body: {
      type: 'text',
      text,
      clientUploadId: `ghost-thread-${crypto.randomUUID()}`,
      ghostRequesterId: requesterUserId,
      ...(replyToMessageId
        ? { threadAnchorMessageId: replyToMessageId, replyToMessageId }
        : {}),
    },
  });
}

async function createEddieCoachReply({
  chatId,
  requesterUserId,
  query,
  replyToMessageId,
  publicThreadReply = false,
}) {
  const q = typeof query === 'string' ? query.trim() : '';
  if (!q) return null;
  const out = await coachEddieInChat({ chatId, requesterUserId, query: q });
  const text = typeof out.text === 'string' ? out.text.trim() : '';
  if (!text) return null;
  await ensureAgentIdentity(chatId, EDDIE_USER_ID, EDDIE_NAME);
  return messageService.createMessage({
    chatId,
    senderId: EDDIE_USER_ID,
    body: {
      type: 'text',
      text,
      clientUploadId: `eddie-coach-${crypto.randomUUID()}`,
      ...(replyToMessageId
        ? publicThreadReply
          ? { threadAnchorMessageId: replyToMessageId, replyToMessageId }
          : { replyToMessageId }
        : {}),
      ...(publicThreadReply ? {} : { ghostRequesterId: requesterUserId }),
    },
  });
}

async function buildAndCreateReply({
  chatId,
  requesterUserId,
  commandText,
  replyToMessageId,
  publicThreadReply = false,
}) {
  const parsed = parseAgentCommand(commandText);
  if (parsed == null) return null;
  const isGhost = parsed.command === '/ghost';
  const senderId = isGhost ? GHOST_USER_ID : EDDIE_USER_ID;
  const senderName = isGhost ? GHOST_NAME : EDDIE_NAME;
  await ensureAgentIdentity(chatId, senderId, senderName);

  const requester = await one('SELECT display_name FROM users WHERE id = ? LIMIT 1', [requesterUserId]);
  const requesterName = String(requester?.display_name || 'friend').trim() || 'friend';
  const [snapshot, crewContext] = await Promise.all([
    fetchCircleSnapshot(chatId),
    loadEddieCrewContext(),
  ]);
  const reportId = isGhost
    ? await maybeCreateGhostReport({ requesterUserId, chatId, query: parsed.query })
    : null;
  const aiText = await requestAgentModel({
    command: parsed.command,
    query: parsed.query,
    requesterName,
    snapshot,
    crewContext,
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
      ...(replyToMessageId
        ? publicThreadReply
          ? { threadAnchorMessageId: replyToMessageId, replyToMessageId }
          : { replyToMessageId }
        : {}),
      /** Slash /Rivenn in circles is public (thread comments). /ghost stays private to requester. */
      ...(isGhost && !publicThreadReply ? { ghostRequesterId: requesterUserId } : {}),
    },
  });
}

async function resolveDiscussionRootMessageId({ chatId, text, quoteMessageId, threadAnchorMessageId }) {
  const raw = String(text || '').trim();
  if (!/\/(?:eddie|rivenn)\s+open(?:\s+a)?\s+discussion\b/i.test(raw)) return null;
  const dm = await one('SELECT chat_id FROM private_chats WHERE chat_id = ? LIMIT 1', [chatId]);
  if (dm) return null;
  const rootId = String(quoteMessageId || threadAnchorMessageId || '').trim();
  if (!rootId) return null;
  const row = await one(
    `SELECT sender_id FROM messages WHERE id = ? AND chat_id = ? AND deleted_at IS NULL LIMIT 1`,
    [rootId, chatId]
  );
  if (!row) return null;
  const sid = String(row.sender_id || '').trim();
  if (!sid || sid === EDDIE_USER_ID || sid === GHOST_USER_ID) return null;
  return { rootMessageId: rootId };
}

async function tryStartDiscussionPollFromUserCommand({
  chatId,
  requesterUserId,
  text,
  quoteMessageId,
  threadAnchorMessageId,
}) {
  const rootSpec = await resolveDiscussionRootMessageId({
    chatId,
    text,
    quoteMessageId,
    threadAnchorMessageId,
  });
  if (!rootSpec) return null;
  const { rootMessageId } = rootSpec;

  await ensureAgentIdentity(chatId, EDDIE_USER_ID, EDDIE_NAME);
  const opened = await messageService.openDiscussionSession({
    chatId,
    rootMessageId,
    requesterUserId,
  });
  return seedDiscussionThreadWelcome({
    chatId,
    rootMessageId,
    endsAt: opened.endsAt,
    timeLeftLabel: opened.timeLeftLabel,
  });
}

async function seedDiscussionThreadWelcome({ chatId, rootMessageId, endsAt, timeLeftLabel }) {
  await ensureAgentIdentity(chatId, EDDIE_USER_ID, EDDIE_NAME);
  const left =
    typeof timeLeftLabel === 'string' && timeLeftLabel.trim()
      ? timeLeftLabel.trim()
      : messageService.formatDiscussionTimeLeft(endsAt);
  const text = left
    ? `Timed side discussion is open (${left}). Reply here about the earlier message — auto-closes when time is up, or the host can end early. Optional: what’s the one thing we should settle in this thread?`
    : 'Timed side discussion is open. Reply here about the earlier message — it closes automatically after a few hours, or when the host ends it.';
  return messageService.createMessage({
    chatId,
    senderId: EDDIE_USER_ID,
    body: {
      type: 'text',
      text,
      clientUploadId: `eddie-discussion-seed-${crypto.randomUUID()}`,
      threadAnchorMessageId: rootMessageId,
      replyToMessageId: rootMessageId,
    },
  });
}

module.exports = {
  EDDIE_USER_ID,
  GHOST_USER_ID,
  isAgentCommand,
  isAgentInvoke,
  isDiscussionOpenCommand,
  isEddieSenderRow,
  isGhostSenderRow,
  parseAgentCommand,
  parseEddieNaturalMention,
  resolveAgentInvoke,
  buildAndCreateReply,
  createEddieCoachReply,
  createEddieThreadReply,
  createGhostThreadReply,
  coachEddieInChat,
  tryStartDiscussionPollFromUserCommand,
  seedDiscussionThreadWelcome,
};
