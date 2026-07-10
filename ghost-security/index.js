/**
 * Ghost Security — public module API.
 */

const { config, isEnabled } = require('./config');
const { clientKey } = require('./lib/clientKey');
const { addThreat, getScore, resetThreat, listTopThreats } = require('./lib/threatScore');
const { blockIp, isBlocked, unblockIp, listBlocked, getBlockInfo } = require('./lib/blocklist');
const { pushEvent, listEvents } = require('./lib/events');
const { createProbeGuard, recordThreat, sendBlocked } = require('./middleware/probeGuard');
const { createAdminShield, createAdminGhostStatusHandler } = require('./middleware/adminShield');
const { createHoneypotRouter } = require('./routes/honeypotRoutes');
const { getSecuritySnapshot } = require('./lib/snapshot');

module.exports = {
  config,
  isEnabled,
  clientKey,
  addThreat,
  getScore,
  resetThreat,
  listTopThreats,
  blockIp,
  isBlocked,
  unblockIp,
  listBlocked,
  getBlockInfo,
  pushEvent,
  listEvents,
  recordThreat,
  sendBlocked,
  getSecuritySnapshot,
  createProbeGuard,
  createAdminShield,
  createAdminGhostStatusHandler,
  createHoneypotRouter,
};
