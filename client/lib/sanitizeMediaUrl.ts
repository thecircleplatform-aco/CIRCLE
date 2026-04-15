/**
 * Recover display/play URLs when R2_PUBLIC_BASE_URL was mis-pasted (e.g. host + `https//` + host).
 */
export function sanitizePublicMediaUrl(url: string | undefined): string {
  if (!url || typeof url !== 'string') {
    return '';
  }
  const u = url.replace(/https\/\//gi, 'https://').replace(/http\/\//gi, 'http://');
  const r2 = u.match(/https:\/\/[a-z0-9-]+\.r2\.dev(\/[^\s]*)?/i);
  if (r2) {
    return r2[0];
  }
  try {
    return new URL(u).href;
  } catch {
    return url;
  }
}
