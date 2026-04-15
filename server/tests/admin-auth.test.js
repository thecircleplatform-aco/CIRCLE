const test = require('node:test');
const assert = require('node:assert/strict');
const adminService = require('../adminService');

test('canAccessByAllowlist matches configured admin emails', () => {
  process.env.ADMIN_EMAIL_ALLOWLIST = 'admin@example.com,owner@example.com';
  assert.equal(adminService.canAccessByAllowlist('admin@example.com'), true);
  assert.equal(adminService.canAccessByAllowlist('ADMIN@example.com'), true);
  assert.equal(adminService.canAccessByAllowlist('user@example.com'), false);
});
