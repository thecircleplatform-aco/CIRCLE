const r2 = require('../r2Presign');

function validateMediaUrls(body) {
  const host = r2.parseAllowedPublicHost();
  if (body.type === 'image' || body.type === 'video') {
    const album =
      body.type === 'image' && Array.isArray(body.imageAlbum) ? body.imageAlbum : null;
    if (album && album.length >= 2) {
      const slice = album.slice(0, 12);
      for (const url of slice) {
        const u = typeof url === 'string' ? url.trim() : '';
        if (!u || !r2.isAllowedMediaPublicUrl(u, host)) return false;
      }
      if (body.thumbnailUrl) {
        const t = String(body.thumbnailUrl).trim();
        if (t && !r2.isAllowedMediaPublicUrl(t, host)) return false;
      }
      return true;
    }
    const u = typeof body.mediaUrl === 'string' ? body.mediaUrl.trim() : '';
    if (!u || !r2.isAllowedMediaPublicUrl(u, host)) return false;
    if (body.thumbnailUrl) {
      const t = String(body.thumbnailUrl).trim();
      if (t && !r2.isAllowedMediaPublicUrl(t, host)) return false;
    }
    return true;
  }
  if (body.type === 'voice' && body.mediaUrl) {
    const u = String(body.mediaUrl).trim();
    if (!r2.isAllowedMediaPublicUrl(u, host)) return false;
  }
  if (body.type === 'document' && body.mediaUrl) {
    const u = String(body.mediaUrl).trim();
    if (!u || !r2.isAllowedMediaPublicUrl(u, host)) return false;
  }
  return true;
}

module.exports = { validateMediaUrls };
