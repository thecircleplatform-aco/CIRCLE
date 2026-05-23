/**
 * Seeds Explore network: ~300 discover circles, 5000 synthetic users, memberships,
 * profile photos, and chat messages so Public/Personal tabs feel alive.
 *
 * Usage:
 *   node scripts/seed-explore-network.js
 *   node scripts/seed-explore-network.js --users=5000 --members=1200 --messages=90
 *
 * Re-run safe: removes prior `circle.seed+*@circle.local` users first.
 */
const crypto = require('crypto');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

const { initDb, one, many, q, getPool } = require('../db');
const circleSpaceService = require('../circleSpaceService');
const messageService = require('../messageService');
const { generateCandidate } = require('../circleId');
const { buildDiscoverCircleSeeds } = require('../data/exploreNetworkCatalog');

const SEED_EMAIL_DOMAIN = 'circle.local';
const SEED_EMAIL_PREFIX = 'circle.seed+';

function parseArgs() {
  const out = { users: 100, membersPerCircle: 80, messagesPerCircle: 24 };
  for (const arg of process.argv.slice(2)) {
    const m = /^--(\w+)=(\d+)$/.exec(arg);
    if (!m) continue;
    if (m[1] === 'users') out.users = Math.min(500, Math.max(50, Number(m[2])));
    if (m[1] === 'members') out.membersPerCircle = Math.min(5000, Math.max(50, Number(m[2])));
    if (m[1] === 'messages') out.messagesPerCircle = Math.min(300, Math.max(10, Number(m[2])));
  }
  return out;
}

function pick(arr) {
  return arr[crypto.randomInt(0, arr.length)];
}

function shuffleInPlace(arr) {
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

const FIRST = [
  'James', 'Mary', 'Wei', 'Li', 'Priya', 'Arjun', 'Sofia', 'Lucas', 'Emma', 'Noah',
  'Olivia', 'Liam', 'Ava', 'Mia', 'Ethan', 'Yuki', 'Hana', 'Kenji', 'Min', 'Jin',
  'Sakura', 'Diego', 'Camila', 'Mateo', 'Fatima', 'Omar', 'Aisha', 'Amir', 'Nina',
  'Ivan', 'Elena', 'Marco', 'Lucia', 'Chloe', 'Hugo', 'Zara', 'Leo', 'Maya', 'Raj',
  'Anika', 'Chen', 'Mei', 'Tuan', 'Linh', 'Siti', 'Budi', 'Kwame', 'Ama', 'Kofi',
  'Sven', 'Ingrid', 'Lars', 'Freya', 'Pavel', 'Anya', 'Dmitri', 'Zoe', 'Theo', 'Isla',
];

const LAST = [
  'Smith', 'Johnson', 'Garcia', 'Kim', 'Patel', 'Nguyen', 'Silva', 'Khan', 'Chen', 'Wang',
  'Singh', 'Brown', 'Miller', 'Davis', 'Lopez', 'Martinez', 'Anderson', 'Taylor', 'Thomas', 'Lee',
  'Walker', 'Hall', 'Allen', 'Young', 'King', 'Wright', 'Scott', 'Green', 'Baker', 'Adams',
  'Nelson', 'Hill', 'Moore', 'Clark', 'Lewis', 'Robinson', 'Torres', 'Flores', 'Rivera', 'Cohen',
  'Murphy', 'Cook', 'Morgan', 'Bell', 'Ward', 'Cruz', 'Reyes', 'Santos', 'Costa', 'Rossi',
];

const COUNTRY_WEIGHTS = [
  ['US', 11], ['IN', 14], ['CN', 13], ['ID', 6], ['PK', 5], ['BR', 5], ['NG', 4], ['BD', 4],
  ['MX', 4], ['JP', 3], ['PH', 3], ['VN', 3], ['TR', 3], ['DE', 3], ['GB', 3], ['FR', 3],
  ['KR', 2], ['CA', 2], ['AU', 2], ['TH', 2], ['PL', 2], ['UA', 2], ['EG', 2], ['SA', 2],
  ['AR', 2], ['CO', 2], ['ZA', 2], ['KE', 2], ['LK', 2], ['MY', 2], ['SG', 2], ['TW', 2],
  ['HK', 1], ['IT', 2], ['ES', 2], ['NL', 1], ['SE', 1], ['NO', 1], ['PT', 1], ['GR', 1],
  ['RU', 2], ['AE', 2], ['IL', 1], ['CL', 1], ['PE', 1], ['IE', 1], ['NZ', 1],
];

function pickCountry() {
  const total = COUNTRY_WEIGHTS.reduce((s, [, w]) => s + w, 0);
  let r = crypto.randomInt(0, total);
  for (const [code, w] of COUNTRY_WEIGHTS) {
    r -= w;
    if (r < 0) return code;
  }
  return 'US';
}

function displayName() {
  return `${pick(FIRST)} ${pick(LAST)}`;
}

function avatarUrl(userId) {
  return `https://api.dicebear.com/7.x/avataaars/png?seed=${encodeURIComponent(userId)}&backgroundColor=b6e3f4,c0aede,d1d4f9`;
}

function allocateCircleIds(count, taken) {
  const ids = [];
  while (ids.length < count) {
    const id = generateCandidate();
    if (!taken.has(id)) {
      taken.add(id);
      ids.push(id);
    }
  }
  return ids;
}

function messageLinesForCircle(circle) {
  const title = circle.title;
  const tag = circle.interestTags || 'community';
  return [
    `Hey ${title} — glad to be here.`,
    `Anyone else into ${tag.split(',')[0]}?`,
    `Good morning from ${title}!`,
    `What are you all working on today?`,
    `Just joined — say hi!`,
    `Weekend plans anyone?`,
    `This community feels active already.`,
    `Sharing something cool I found today.`,
    `Who's online right now?`,
    `Respectful vibes only — love this room.`,
    `Question for ${title}: best tips for newcomers?`,
    `Voice chat later?`,
    `Photos from my city today — beautiful day.`,
    `Looking for friends who share ${tag.split(',')[0]} interests.`,
    `Late night crew checking in.`,
    `Happy to help if anyone needs advice.`,
    `Celebrating a small win today.`,
    `Music recs welcome here.`,
    `Study session in this circle?`,
    `Trading talk welcome or off-topic?`,
  ];
}

let messageSchema = null;

async function detectMessageSchema() {
  if (messageSchema) return messageSchema;
  try {
    const row = await one(
      `SELECT 1 AS ok FROM information_schema.columns
        WHERE table_name = 'messages' AND column_name = 'type' LIMIT 1`,
      []
    );
    messageSchema = row ? 'pg_full' : 'minimal';
  } catch {
    messageSchema = 'minimal';
  }
  return messageSchema;
}

async function insertTextMessage({ id, chatId, senderId, text, createdAt }) {
  const schema = await detectMessageSchema();
  if (schema === 'pg_full') {
    await q(
      `INSERT INTO messages (id, chat_id, sender_id, type, text, status, created_at, ghost_public)
       VALUES (?, ?, ?, 'text', ?, 'sent', ?, 0)
       ON CONFLICT (id) DO NOTHING`,
      [id, chatId, senderId, text, createdAt]
    );
  } else {
    await q(
      `INSERT INTO messages (id, chat_id, sender_id, text, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO NOTHING`,
      [id, chatId, senderId, text, createdAt]
    );
  }
}

async function clearPreviousSeedUsers() {
  const rows = await many(
    `SELECT id FROM users WHERE email LIKE ?`,
    [`${SEED_EMAIL_PREFIX}%@${SEED_EMAIL_DOMAIN}`]
  );
  if (!rows.length) return 0;
  const ids = rows.map((r) => r.id);
  const chunk = 400;
  for (let i = 0; i < ids.length; i += chunk) {
    const slice = ids.slice(i, i + chunk);
    const ph = slice.map(() => '?').join(',');
    await q(`DELETE FROM messages WHERE sender_id IN (${ph})`, slice);
    await q(`DELETE FROM chat_members WHERE user_id IN (${ph})`, slice);
    await q(`DELETE FROM users WHERE id IN (${ph})`, slice);
  }
  return ids.length;
}

async function createSeedUsers(count) {
  const taken = new Set();
  const existing = await many(`SELECT circle_id FROM users WHERE circle_id IS NOT NULL`, []);
  for (const r of existing) {
    if (r.circle_id) taken.add(String(r.circle_id));
  }
  const circleIds = allocateCircleIds(count, taken);
  const now = Date.now();
  const users = [];
  const batchSize = 200;

  for (let i = 0; i < count; i += 1) {
    const id = crypto.randomUUID();
    const country = pickCountry();
    const name = displayName();
    const email = `${SEED_EMAIL_PREFIX}${i}@${SEED_EMAIL_DOMAIN}`;
    const interests = [pick(['music', 'gaming', 'travel', 'tech', 'art', 'sports', 'food', 'film']), pick(['friends', 'study', 'fitness', 'crypto', 'anime'])].join(',');
    const activeAt = now - crypto.randomInt(0, 10 * 86400000);
    users.push({
      id,
      name,
      email,
      circleId: circleIds[i],
      country,
      interests,
      activeAt,
    });
  }

  for (let i = 0; i < users.length; i += batchSize) {
    const batch = users.slice(i, i + batchSize);
    for (const u of batch) {
      await q(
        `INSERT INTO users (
          id, display_name, created_at, circle_id, email, avatar_url, country, gender,
          profile_interests, bio, profile_completed, onboarding_completed, account_status,
          profile_visibility, last_profile_active_at, translation_lang
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, 1, 'active', 'everyone', ?, 'en')
        ON CONFLICT (id) DO UPDATE SET
          display_name = EXCLUDED.display_name,
          avatar_url = EXCLUDED.avatar_url,
          country = EXCLUDED.country,
          profile_interests = EXCLUDED.profile_interests,
          last_profile_active_at = EXCLUDED.last_profile_active_at`,
        [
          u.id,
          u.name,
          now - crypto.randomInt(0, 90 * 86400000),
          u.circleId,
          u.email,
          avatarUrl(u.id),
          u.country,
          pick(['male', 'female', 'other']),
          u.interests,
          `Hello from ${u.country}. Open to chat and new friends.`,
          u.activeAt,
        ]
      );
    }
    console.log(`[seed-explore] users ${Math.min(i + batchSize, users.length)}/${users.length}`);
  }

  return users;
}

function usersForCircle(allUsers, circle, cap) {
  const hint = circle.countryHint;
  const matched = hint ? allUsers.filter((u) => u.country === hint) : [];
  const pool = matched.length >= cap * 0.35 ? matched : allUsers;
  const copy = [...pool];
  shuffleInPlace(copy);
  return copy.slice(0, Math.min(cap, copy.length));
}

async function batchInsertMembers(chatId, userIds) {
  const now = Date.now();
  const batchSize = 180;
  for (let i = 0; i < userIds.length; i += batchSize) {
    const slice = userIds.slice(i, i + batchSize);
    const values = [];
    const params = [];
    for (const uid of slice) {
      const joined = now - crypto.randomInt(0, 60 * 86400000);
      values.push('(?, ?, ?, ?)');
      params.push(chatId, uid, joined, joined);
    }
    await q(
      `INSERT INTO chat_members (chat_id, user_id, joined_at, last_read_at)
       VALUES ${values.join(',')}
       ON CONFLICT (chat_id, user_id) DO NOTHING`,
      params
    );
  }
}

async function assignMembers(circles, users, membersPerCircle) {
  let total = 0;
  const alwaysAll = new Set(['splshpro', 'aco', 'friends', 'main']);

  for (const circle of circles) {
    const chatId = circle.chat_id || `circle-${circle.id}`;
    const cap = alwaysAll.has(circle.id)
      ? users.length
      : Math.min(membersPerCircle, users.length);
    const picks =
      circle.id === 'main'
        ? users
        : usersForCircle(
            users,
            {
              countryHint: circle.countryHint,
              title: circle.title,
              interestTags: circle.interestTags,
            },
            cap
          );

    await batchInsertMembers(
      chatId,
      picks.map((u) => u.id)
    );
    total += picks.length;
    console.log(`[seed-explore] members ${circle.slug}: ${picks.length}`);
  }
  return total;
}

async function batchInsertMessages(rows) {
  if (!rows.length) return;
  const schema = await detectMessageSchema();
  const batchSize = 120;
  for (let i = 0; i < rows.length; i += batchSize) {
    const slice = rows.slice(i, i + batchSize);
    if (schema === 'pg_full') {
      const values = [];
      const params = [];
      for (const r of slice) {
        values.push("(?, ?, ?, 'text', ?, 'sent', ?, 0)");
        params.push(r.id, r.chatId, r.senderId, r.text, r.createdAt);
      }
      await q(
        `INSERT INTO messages (id, chat_id, sender_id, type, text, status, created_at, ghost_public)
         VALUES ${values.join(',')}
         ON CONFLICT (id) DO NOTHING`,
        params
      );
    } else {
      const values = [];
      const params = [];
      for (const r of slice) {
        values.push('(?, ?, ?, ?, ?)');
        params.push(r.id, r.chatId, r.senderId, r.text, r.createdAt);
      }
      await q(
        `INSERT INTO messages (id, chat_id, sender_id, text, created_at)
         VALUES ${values.join(',')}
         ON CONFLICT (id) DO NOTHING`,
        params
      );
    }
  }
}

async function seedMessages(circles, users, messagesPerCircle) {
  const catalog = buildDiscoverCircleSeeds();
  const metaById = new Map(catalog.map((c) => [c.id, c]));
  const now = Date.now();
  let total = 0;

  for (const circle of circles) {
    if (circle.id === 'main') continue;
    const chatId = circle.chat_id;
    const meta = metaById.get(circle.id) || { title: circle.title, interestTags: 'community' };
    const lines = messageLinesForCircle(meta);
    const speakers = usersForCircle(users, meta, Math.min(120, users.length));
    if (!speakers.length) continue;

    const rows = [];
    for (let m = 0; m < messagesPerCircle; m += 1) {
      const sender = speakers[m % speakers.length];
      const text = lines[m % lines.length].replace(/\{title\}/g, meta.title);
      rows.push({
        id: crypto.randomUUID(),
        chatId,
        senderId: sender.id,
        text,
        createdAt: now - crypto.randomInt(3600000, 21 * 86400000),
      });
    }
    await batchInsertMessages(rows);
    total += rows.length;
    if (total % 8000 === 0 && total > 0) {
      console.log(`[seed-explore] messages so far: ${total}`);
    }
  }
  return total;
}

async function main() {
  const opts = parseArgs();
  console.log('[seed-explore] starting', opts);

  await initDb();
  await messageService.ensureDefaultChat();
  await circleSpaceService.seedCircles();

  const removed = await clearPreviousSeedUsers();
  console.log(`[seed-explore] removed ${removed} prior seed users`);

  const users = await createSeedUsers(opts.users);
  console.log(`[seed-explore] created ${users.length} users`);

  const circleRows = await many(
    `SELECT id, slug, title, chat_id FROM circles WHERE id <> 'main' OR slug = 'main'`,
    []
  );
  const catalog = buildDiscoverCircleSeeds();
  const metaById = new Map(catalog.map((c) => [c.id, c]));
  const circles = circleRows.map((r) => ({
    ...r,
    countryHint: metaById.get(r.id)?.countryHint || null,
    interestTags: metaById.get(r.id)?.interestTags || '',
  }));

  const memberRows = await assignMembers(circles, users, opts.membersPerCircle);
  console.log(`[seed-explore] membership rows inserted ~${memberRows}`);

  const msgCount = await seedMessages(circles, users, opts.messagesPerCircle);
  console.log(`[seed-explore] messages inserted ~${msgCount}`);

  await circleSpaceService.syncAllCircleMemberCounts();

  const summary = await one(
    `SELECT
      (SELECT COUNT(*)::bigint FROM circles) AS circles,
      (SELECT COUNT(*)::bigint FROM users WHERE email LIKE ?) AS seed_users,
      (SELECT COUNT(*)::bigint FROM messages) AS messages`,
    [`${SEED_EMAIL_PREFIX}%@${SEED_EMAIL_DOMAIN}`]
  );
  console.log('[seed-explore] done', {
    circles: Number(summary?.circles || 0),
    seedUsers: Number(summary?.seed_users || 0),
    messages: Number(summary?.messages || 0),
  });
}

main()
  .catch((err) => {
    console.error('[seed-explore] failed', err);
    process.exit(1);
  })
  .finally(async () => {
    const pool = getPool();
    if (pool) await pool.end().catch(() => {});
  });
