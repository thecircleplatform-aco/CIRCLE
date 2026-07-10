/**
 * Known scanner / probe paths — hitting these raises threat score.
 */

const PROBE_PATTERNS = [
  /^\/wp-admin/i,
  /^\/wp-login\.php/i,
  /^\/phpmyadmin/i,
  /^\/\.env$/i,
  /^\/\.git/i,
  /^\/admin\/config\.php/i,
  /^\/xmlrpc\.php/i,
  /^\/api\/v1\/users\/export/i,
  /^\/api\/internal\//i,
  /^\/backup\.sql/i,
  /^\/database\.sql/i,
];

function isProbePath(pathname) {
  const p = String(pathname || '');
  return PROBE_PATTERNS.some((re) => re.test(p));
}

module.exports = { PROBE_PATTERNS, isProbePath };
