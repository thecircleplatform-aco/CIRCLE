/**
 * Progressive delay — slows automated probes without harming hardware.
 */

const { config } = require('../config');
const { getScore } = require('./threatScore');

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function tarpitDelayMs(ip) {
  const score = getScore(ip);
  if (score < 20) return 0;
  const tier = Math.floor(score / 25);
  const ms = config.tarpitBaseMs * tier;
  return Math.min(config.tarpitMaxMs, ms);
}

async function applyTarpit(ip) {
  const ms = tarpitDelayMs(ip);
  if (ms > 0) await sleep(ms);
  return ms;
}

module.exports = { tarpitDelayMs, applyTarpit, sleep };
