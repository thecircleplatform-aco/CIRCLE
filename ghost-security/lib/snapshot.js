const { config, isEnabled } = require('../config');
const { listTopThreats } = require('./threatScore');
const { listBlocked } = require('./blocklist');
const { listEvents } = require('./events');

function getSecuritySnapshot() {
  return {
    enabled: isEnabled(),
    blockThreshold: config.blockThreshold,
    blockedIps: listBlocked(30),
    topThreats: listTopThreats(20),
    recentEvents: listEvents({ limit: 40 }),
  };
}

module.exports = { getSecuritySnapshot };
