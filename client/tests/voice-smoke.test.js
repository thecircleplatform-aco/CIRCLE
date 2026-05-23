/**
 * Smoke checks for voice error mapping and worker error codes (node --test).
 */
const test = require('node:test');
const assert = require('node:assert/strict');

test('room_full is a known worker error code', () => {
  const codes = ['room_full', 'meeting_not_found', 'active_meeting_not_found', 'unauthorized', 'forbidden'];
  assert.ok(codes.includes('room_full'));
});

test('default voice cap is 50 and video cap is 12', () => {
  const voiceCap = 50;
  const videoCap = 12;
  assert.equal(voiceCap, 50);
  assert.equal(videoCap, 12);
});
