const test = require('node:test');
const assert = require('node:assert/strict');
const { buildCircleFeedFilter } = require('../dropsService');

test('buildCircleFeedFilter returns empty filter when circleId is omitted', async () => {
  const one = async () => {
    throw new Error('db should not be queried without circleId');
  };
  const out = await buildCircleFeedFilter({ circleId: '', userId: 'user-1', one });
  assert.deepEqual(out, { circleFilter: '', circleParams: [] });
});

test('buildCircleFeedFilter throws NOT_FOUND when circle does not exist', async () => {
  const one = async (sql) => {
    if (sql.includes('FROM circles')) return null;
    return null;
  };
  await assert.rejects(
    () => buildCircleFeedFilter({ circleId: 'missing-circle', userId: 'user-1', one }),
    (err) => err.code === 'NOT_FOUND'
  );
});

test('buildCircleFeedFilter throws NOT_MEMBER when user is not in circle', async () => {
  const one = async (sql) => {
    if (sql.includes('FROM circles')) return { id: 'circle-1' };
    if (sql.includes('chat_members')) return null;
    return null;
  };
  await assert.rejects(
    () => buildCircleFeedFilter({ circleId: 'circle-1', userId: 'user-1', one }),
    (err) => err.code === 'NOT_MEMBER'
  );
});

test('buildCircleFeedFilter applies circle scope for members', async () => {
  const one = async (sql) => {
    if (sql.includes('FROM circles')) return { id: 'circle-1' };
    if (sql.includes('chat_members')) return { ok: 1 };
    return null;
  };
  const out = await buildCircleFeedFilter({ circleId: 'circle-1', userId: 'user-1', one });
  assert.equal(out.circleFilter, ' AND p.circle_id = ?');
  assert.deepEqual(out.circleParams, ['circle-1']);
});
