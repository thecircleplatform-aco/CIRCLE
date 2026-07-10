/**
 * Resolve client IP (respects Fly/proxy x-forwarded-for).
 */

function clientKey(req) {
  const xf = req.headers['x-forwarded-for'];
  if (typeof xf === 'string' && xf.length > 0) {
    return xf.split(',')[0].trim();
  }
  return req.socket?.remoteAddress || 'local';
}

module.exports = { clientKey };
