/** Default Help → Crew roster when `web.teamMembers` is empty in CMS. */
const DEFAULT_WEB_TEAM_MEMBERS = [
  {
    id: 'nikil-nikesh',
    name: 'Nikil Nikesh',
    role: 'Owner & Founder',
    badge: 'founder',
    nationality: 'Sri Lankan',
    aliases: 'Nikil, Nikesh',
    bio: 'Sri Lankan founder of Circle and ACO Network. The Splash Pro / Eddie persona in chat.',
    focus: 'The Circle platform · ACO Network',
    imageSeed: 'nikil-nikesh',
  },
  {
    id: 'zhang-jing-ru',
    name: 'Zhang Jing-Ru',
    role: 'Co-founder · UI/UX',
    badge: 'cofounder',
    nationality: 'Chinese',
    aliases: '张静茹',
    bio: 'Chinese co-founder. Nikil’s main product partner; co-built Circle’s direction and designed the app UI/UX.',
    focus: 'UI/UX · Product design',
    imageSeed: 'zhang-jing-ru',
  },
];

const CREW_ROSTER_EXCLUDED_IDS = new Set(['nalina-sangeeth']);

const CREW_NATIONALITY_BY_ID = {
  'nikil-nikesh': 'Sri Lankan',
  'zhang-jing-ru': 'Chinese',
};

function isExcludedCrewMember(m) {
  return CREW_ROSTER_EXCLUDED_IDS.has(String(m?.id || '').trim());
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
    if (!isExcludedCrewMember(m)) ordered.push(m);
  }
  return ordered;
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

/** One-line summary per person for Eddie / Ghost prompts. */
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
  if (badge === 'founder') head.push('[Founder]');
  else if (badge === 'cofounder') head.push('[Co-founder]');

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

function crewPromptBlock(crewLines) {
  return {
    source: 'Circle app → You → Help → Crew (same roster users see in the app)',
    members: Array.isArray(crewLines) ? crewLines : [],
    usageRules: [
      'When asked about the team, founders, or who built Circle, use only this roster.',
      'Nikil Nikesh is the Sri Lankan founder; Zhang Jing-Ru is the Chinese co-founder (UI/UX).',
      'Do not invent other executives or nationalities.',
    ],
  };
}

module.exports = {
  DEFAULT_WEB_TEAM_MEMBERS,
  resolveWebTeamMembers,
  mergeCrewWithDefaults,
  formatCrewRosterForEddie,
  fetchCrewRosterForAgent,
  fetchCrewRosterLinesForAgent,
  crewPromptBlock,
};
