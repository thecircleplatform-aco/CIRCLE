/**
 * Ring buffer of Ghost security events (in-memory; persist via admin audit later).
 */

const { config } = require('../config');

const ring = [];

function pushEvent(event) {
  const row = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
    at: Date.now(),
    ...event,
  };
  ring.unshift(row);
  while (ring.length > config.eventRingSize) ring.pop();
  return row;
}

function listEvents({ limit = 100, type = null } = {}) {
  let items = ring;
  if (type) {
    const t = String(type);
    items = items.filter((e) => e.type === t);
  }
  return items.slice(0, Math.max(1, Math.min(limit, config.eventRingSize)));
}

module.exports = { pushEvent, listEvents };
