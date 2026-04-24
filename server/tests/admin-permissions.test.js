const test = require('node:test');
const assert = require('node:assert/strict');

const adminService = require('../adminService');
const { requireSuperAdmin } = require('../authMiddleware');

function makeRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test('requireSuperAdmin returns 401 without user id', async () => {
  const mw = requireSuperAdmin();
  const req = { circleUserId: null };
  const res = makeRes();
  let nextCalled = false;
  await mw(req, res, () => {
    nextCalled = true;
  });
  assert.equal(nextCalled, false);
  assert.equal(res.statusCode, 401);
  assert.equal(res.body?.error, 'unauthorized');
});

test('requireSuperAdmin returns 403 for non-superadmin', async () => {
  const orig = adminService.isSuperAdminUser;
  adminService.isSuperAdminUser = async () => false;
  const mw = requireSuperAdmin();
  const req = { circleUserId: 'user-1' };
  const res = makeRes();
  let nextCalled = false;
  try {
    await mw(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 403);
    assert.equal(res.body?.error, 'superadmin_required');
  } finally {
    adminService.isSuperAdminUser = orig;
  }
});

test('requireSuperAdmin calls next for superadmin user', async () => {
  const orig = adminService.isSuperAdminUser;
  adminService.isSuperAdminUser = async () => true;
  const mw = requireSuperAdmin();
  const req = { circleUserId: 'user-1' };
  const res = makeRes();
  let nextCalled = false;
  try {
    await mw(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, true);
    assert.equal(res.statusCode, 200);
  } finally {
    adminService.isSuperAdminUser = orig;
  }
});
