const test = require('node:test');
const assert = require('node:assert/strict');

const { userSegmentWhere } = require('../adminService');

test('userSegmentWhere maps segments to SQL predicates', () => {
  assert.match(userSegmentWhere('banned'), /DISTINCT FROM 'active'/);
  assert.match(userSegmentWhere('paid'), /feature_licenses/i);
  assert.match(userSegmentWhere('free'), /NOT/);
  assert.match(userSegmentWhere('flagged'), /user_admin_flags/i);
  assert.equal(userSegmentWhere('all'), 'TRUE');
  assert.equal(userSegmentWhere(''), 'TRUE');
});
