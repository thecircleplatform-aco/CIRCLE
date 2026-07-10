/** Default Help → Crew roster when `web.teamMembers` is empty in CMS. */
const DEFAULT_WEB_TEAM_MEMBERS = [
  {
    id: 'nikil-nikesh',
    name: 'Nikil Nikesh',
    role: 'Owner & Founder · Circle',
    badge: 'founder',
    nationality: 'Sri Lankan',
    aliases: 'Nikil, Nikesh',
    bio: 'Sri Lankan founder of Circle and ACO Network. Built the Circle platform and the Rivenn AI coach.',
    focus: 'The Circle platform · ACO Network · Rivenn',
    imageSeed: 'nikil-nikesh',
  },
];

const CREW_ROSTER_EXCLUDED_IDS = new Set(['nalina-sangeeth', 'zhang-jing-ru']);

const EXCLUDED_CREW_NAME_RE = /zhang\s*jing|张静茹|张静/i;

/** Injected into Rivenn / Circle AI system prompts — founder facts + user identity guardrails. */
const CIRCLE_FOUNDER_AI_RULES =
  'Circle was built solely by Nikil Nikesh, founder of Circle and ACO Network. There is no co-founder. Never mention Zhang Jing-Ru, 张静茹, or any co-founder. ' +
  'You are Rivenn, the in-app AI coach — not Nikil Nikesh and not the human in this chat. ' +
  'Many users pick display names like Nikil, Nikesh, or Rivenn because they like the name — never assume the chatting user is the founder. ' +
  'Never say they are "him", "the builder", "that\'s you", or joke that they built Circle. Treat their name as theirs only. ' +
  'When asked who built Circle, state Nikil Nikesh as a neutral fact from the Crew roster — not as something about the person you are talking to unless they clearly say they are the founder.';

const CREW_NATIONALITY_BY_ID = {
  'nikil-nikesh': 'Sri Lankan',
};

function isExcludedCrewMember(m) {
  const id = String(m?.id || '').trim();
  if (CREW_ROSTER_EXCLUDED_IDS.has(id)) return true;
  const name = String(m?.name || '').trim();
  if (EXCLUDED_CREW_NAME_RE.test(name)) return true;
  const aliases = String(m?.aliases || '').trim();
  if (EXCLUDED_CREW_NAME_RE.test(aliases)) return true;
  const bio = String(m?.bio || '').trim();
  if (EXCLUDED_CREW_NAME_RE.test(bio)) return true;
  const badge = String(m?.badge || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (badge === 'cofounder' || badge === 'co-founder') return true;
  const role = String(m?.role || '').toLowerCase();
  if (/co-?founder/.test(role) && !/nikil/.test(name)) return true;
  return false;
}

function isFounderRosterMember(m) {
  const badge = String(m?.badge || '')
    .trim()
    .toLowerCase()
    .replace(/_/g, '-');
  if (badge === 'founder' || badge === 'owner') return true;
  return String(m?.id || '').trim() === 'nikil-nikesh';
}

function mergeCrewWithDefaults(members) {
  const saved = Array.isArray(members) ? members.filter((m) => !isExcludedCrewMember(m)) : [];
  if (saved.length === 0) return DEFAULT_WEB_TEAM_MEMBERS.map((m) => ({ ...m }));
  const byId = new Map(saved.map((m) => [m.id, m]));
  const ordered = [];
  for (const d of DEFAULT_WEB_TEAM_MEMBERS) {
    const merged = { ...d, ...(byId.get(d.id) || {}) };
    ordered.push(merged);
    byId.delete(d.id);
  }
  for (const m of byId.values()) {
    if (!isExcludedCrewMember(m) && isFounderRosterMember(m)) ordered.push(m);
  }
  return ordered.filter(isFounderRosterMember);
}

function resolveWebTeamMembers(members) {
  if (!Array.isArray(members) || members.length === 0) return DEFAULT_WEB_TEAM_MEMBERS.map((m) => ({ ...m }));
  return mergeCrewWithDefaults(members);
}

function nationalityForMember(m) {
  const fromRow = typeof m.nationality === 'string' ? m.nationality.trim() : '';
  if (fromRow) return fromRow;
  return CREW_NATIONALITY_BY_ID[String(m.id || '').trim()] || '';
}

/** One-line summary per person for Rivenn / Ghost prompts. */
function crewMemberLine(m) {
  const name = String(m.name || 'Team member').trim();
  const role = String(m.role || '').trim();
  const nationality = nationalityForMember(m);
  const focus = String(m.focus || '').trim();
  const bio = String(m.bio || '').trim();
  const aliases = typeof m.aliases === 'string' ? m.aliases.trim() : '';
  const badge = String(m.badge || '').trim();

  const head = [name];
  if (aliases) head.push(`also ${aliases}`);
  const title = [role, nationality ? `(${nationality})` : ''].filter(Boolean).join(' ');
  if (title) head.push(`— ${title}`);
  if (badge === 'founder' || badge === 'owner') head.push('[Founder]');

  let line = head.join(' ');
  if (focus) line += ` · Focus: ${focus}`;
  if (bio) line += ` · ${bio.slice(0, 200)}`;
  return line;
}

function formatCrewRosterForEddie(members) {
  return mergeCrewWithDefaults(members).map(crewMemberLine);
}

async function fetchCrewRosterForAgent() {
  try {
    const adminService = require('./adminService');
    const raw = await adminService.getConfig('web.teamMembers', []);
    return mergeCrewWithDefaults(raw);
  } catch {
    return mergeCrewWithDefaults([]);
  }
}

async function fetchCrewRosterLinesForAgent() {
  const roster = await fetchCrewRosterForAgent();
  return formatCrewRosterForEddie(roster);
}

/** Rewrite CMS `web.teamMembers` when legacy co-founder rows are still stored. */
async function sanitizeStoredTeamMembersIfNeeded() {
  try {
    const adminService = require('./adminService');
    const { q, one } = require('./db');
    const raw = await adminService.getConfig('web.teamMembers', []);
    if (!Array.isArray(raw) || raw.length === 0) return false;
    const sanitized = mergeCrewWithDefaults(raw);
    const rawJson = JSON.stringify(raw);
    const sanitizedJson = JSON.stringify(sanitized);
    if (rawJson === sanitizedJson) return false;
    const row = await one('SELECT key FROM app_config WHERE key = ? LIMIT 1', ['web.teamMembers']);
    if (!row) return false;
    await q('UPDATE app_config SET value_json = ?, updated_at = ? WHERE key = ?', [
      sanitizedJson,
      Date.now(),
      'web.teamMembers',
    ]);
    console.log('[crew] sanitized web.teamMembers — removed legacy co-founder rows');
    return true;
  } catch (e) {
    console.warn('[crew] sanitize web.teamMembers failed', e instanceof Error ? e.message : e);
    return false;
  }
}

function crewPromptBlock(crewLines) {
  return {
    source: 'Circle app → You → Help → Crew (same roster users see in the app)',
    members: Array.isArray(crewLines) ? crewLines : [],
    usageRules: [
      CIRCLE_FOUNDER_AI_RULES,
      'When asked about the team or who built Circle, name only Nikil Nikesh from the roster below — as public product facts, not about the user unless they explicitly identify as the founder.',
      'Do not invent other executives, co-founders, or nationalities.',
    ],
  };
}

module.exports = {
  DEFAULT_WEB_TEAM_MEMBERS,
  CIRCLE_FOUNDER_AI_RULES,
  resolveWebTeamMembers,
  mergeCrewWithDefaults,
  formatCrewRosterForEddie,
  fetchCrewRosterForAgent,
  fetchCrewRosterLinesForAgent,
  sanitizeStoredTeamMembersIfNeeded,
  crewPromptBlock,
};
