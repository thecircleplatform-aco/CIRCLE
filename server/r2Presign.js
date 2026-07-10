const crypto = require('crypto');
const { S3Client, PutObjectCommand, DeleteObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const proxyTokens = require('./r2ProxyTokens');
const { getServerEnv } = require('./envConfig');

/**
 * Fixes common .env mistakes: missing scheme, `https//`, doubled hostnames, pasted junk.
 */
function getNormalizedR2PublicBase() {
  const raw = getServerEnv().r2.publicBaseUrl || '';
  if (!raw) {
    return '';
  }
  const compact = raw.replace(/\s+/g, '');
  const fixedSlashes = compact.replace(/https\/\//gi, 'https://').replace(/http\/\//gi, 'http://');
  const r2Matches = [...fixedSlashes.matchAll(/https:\/\/[a-z0-9.-]+\.r2\.dev/gi)];
  if (r2Matches.length > 0) {
    return r2Matches[r2Matches.length - 1][0].replace(/\/+$/, '');
  }
  const httpsAny = fixedSlashes.match(/https:\/\/[^\s"'<>]+/i);
  if (httpsAny) {
    try {
      return new URL(httpsAny[0]).origin.replace(/\/+$/, '');
    } catch {
      /* continue */
    }
  }
  let s = fixedSlashes.replace(/^\/+/, '');
  if (!/^https?:\/\//i.test(s)) {
    s = `https://${s}`;
  }
  try {
    return new URL(s).origin.replace(/\/+$/, '');
  } catch {
    return '';
  }
}

function createR2Client() {
  const r2 = getServerEnv().r2;
  const accountId = r2.accountId;
  const accessKeyId = r2.accessKeyId;
  const secretAccessKey = r2.secretAccessKey;
  if (!accountId || !accessKeyId || !secretAccessKey) return null;
  return new S3Client({
    region: 'auto',
    endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId, secretAccessKey },
  });
}

function isR2Configured() {
  return Boolean(createR2Client() && getServerEnv().r2.bucketName && getNormalizedR2PublicBase());
}

function parseAllowedPublicHost() {
  const base = getNormalizedR2PublicBase();
  if (!base) return null;
  try {
    return new URL(base).hostname.toLowerCase();
  } catch {
    return null;
  }
}

/** Accept only HTTPS URLs we expect from our R2 / public base (relay safety). */
function isAllowedMediaPublicUrl(url, allowedPublicHost) {
  try {
    const u = new URL(url);
    if (u.protocol !== 'https:' || url.length > 2048) return false;
    const h = u.hostname.toLowerCase();
    if (h.endsWith('.r2.dev')) return true;
    if (h.endsWith('.r2.cloudflarestorage.com')) return true;
    if (allowedPublicHost && h === allowedPublicHost) return true;
    return false;
  } catch {
    return false;
  }
}

const EXT_RE = /^[a-z0-9]{1,8}$/i;

function safeExt(raw, fallback) {
  const e = typeof raw === 'string' ? raw.replace(/^\./, '') : '';
  return EXT_RE.test(e) ? e.toLowerCase() : fallback;
}

function safeContentType(raw, fallback) {
  const c =
    typeof raw === 'string' ? raw.split(';')[0].trim().slice(0, 96) : '';
  return c || fallback;
}

function publicApiBase(req) {
  const env = getServerEnv().publicApiUrl;
  if (env) {
    return env.replace(/\/$/, '');
  }
  const proto = (req.get('x-forwarded-proto') || 'http').split(',')[0].trim();
  const host =
    req.get('x-forwarded-host')?.split(',')[0]?.trim() ||
    req.get('host') ||
    `localhost:${getServerEnv().port}`;
  return `${proto}://${host}`;
}

async function uploadObjectBytes({ key, contentType, body }) {
  const s3 = createR2Client();
  const bucket = getServerEnv().r2.bucketName;
  if (!s3 || !bucket) {
    throw new Error('R2 not configured');
  }
  await s3.send(
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      Body: body,
      ContentType: contentType,
    })
  );
}

function keyFromPublicUrl(url) {
  if (typeof url !== 'string' || !url.trim()) return null;
  const normalizedBase = getNormalizedR2PublicBase();
  try {
    const parsed = new URL(url.trim());
    const allowedHost = parseAllowedPublicHost();
    const host = parsed.hostname.toLowerCase();
    if (allowedHost && host !== allowedHost && !host.endsWith('.r2.dev') && !host.endsWith('.r2.cloudflarestorage.com')) {
      return null;
    }
    const fromPath = parsed.pathname.replace(/^\/+/, '');
    if (fromPath) return fromPath;
  } catch {
    return null;
  }
  if (normalizedBase && url.startsWith(`${normalizedBase}/`)) {
    return url.slice(normalizedBase.length + 1);
  }
  return null;
}

async function deleteObjectByKey(key) {
  const s3 = createR2Client();
  const bucket = getServerEnv().r2.bucketName;
  if (!s3 || !bucket || !key) return false;
  await s3.send(
    new DeleteObjectCommand({
      Bucket: bucket,
      Key: key,
    })
  );
  return true;
}

async function deleteObjectByPublicUrl(url) {
  const key = keyFromPublicUrl(url);
  if (!key) return false;
  return deleteObjectByKey(key);
}

/**
 * POST /api/r2/presign (or legacy voice-upload-url with body.kind default voice)
 * body: { kind: 'voice' | 'image' | 'video', ext: string, contentType: string }
 */
async function handlePresignRequest(req, res) {
  const s3 = createR2Client();
  const bucket = getServerEnv().r2.bucketName;
  const publicBase = getNormalizedR2PublicBase();
  if (!s3 || !bucket || !publicBase) {
    return res.status(503).json({
      ok: false,
      error: 'R2 not configured on server',
    });
  }

  const kindRaw = typeof req.body?.kind === 'string' ? req.body.kind.toLowerCase() : 'voice';
  let kind = 'voice';
  if (kindRaw === 'image') kind = 'image';
  else if (kindRaw === 'video') kind = 'video';
  else if (kindRaw === 'file') kind = 'file';

  const ext = safeExt(
    req.body?.ext,
    kind === 'image' ? 'jpg' : kind === 'video' ? 'mp4' : kind === 'file' ? 'bin' : 'm4a'
  );
  const contentType = safeContentType(
    req.body?.contentType,
    kind === 'image'
      ? 'image/jpeg'
      : kind === 'video'
        ? 'video/mp4'
        : kind === 'file'
          ? 'application/octet-stream'
          : 'application/octet-stream'
  );

  if (kind === 'voice') {
    if (!contentType.toLowerCase().startsWith('audio/')) {
      return res.status(400).json({ ok: false, error: 'contentType must be audio/*' });
    }
  } else if (kind === 'image') {
    if (!contentType.toLowerCase().startsWith('image/')) {
      return res.status(400).json({ ok: false, error: 'contentType must be image/*' });
    }
  } else if (kind === 'video') {
    if (!contentType.toLowerCase().startsWith('video/')) {
      return res.status(400).json({ ok: false, error: 'contentType must be video/*' });
    }
  }

  const id = crypto.randomUUID();
  const key =
    kind === 'voice'
      ? `chat/audio/${id}.${ext}`
      : kind === 'image'
        ? `chat/images/${id}.${ext}`
        : kind === 'file'
          ? `chat/files/${id}.${ext}`
          : `chat/videos/${id}.${ext}`;

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: key,
    ContentType: contentType,
  });

  try {
    const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 900 });
    const publicUrl = `${publicBase}/${key}`;
    const proxyToken = proxyTokens.issue({ key, contentType });
    const proxyUploadUrl = `${publicApiBase(req)}/api/r2/proxy-upload/${proxyToken}`;
    return res.status(200).json({
      ok: true,
      uploadUrl,
      publicUrl,
      key,
      proxyUploadUrl,
    });
  } catch (e) {
    console.error('[r2] presign failed', e);
    return res.status(500).json({ ok: false, error: 'Could not create upload URL' });
  }
}

function warnPublicBaseIfMisconfigured() {
  const env = getServerEnv();
  const r = env.r2;
  const hasAll =
    Boolean(r.accountId && r.accessKeyId && r.secretAccessKey && r.bucketName && r.publicBaseUrl);
  if (!hasAll) return;
  const normalized = getNormalizedR2PublicBase();
  if (!normalized) {
    console.warn(
      '[r2] All R2_* variables are set but R2_PUBLIC_BASE_URL could not be parsed to an https origin. Presign stays disabled until the URL is fixed (e.g. https://pub-xxxx.r2.dev with no junk).'
    );
  }
}

module.exports = {
  createR2Client,
  isR2Configured,
  getNormalizedR2PublicBase,
  parseAllowedPublicHost,
  isAllowedMediaPublicUrl,
  handlePresignRequest,
  uploadObjectBytes,
  keyFromPublicUrl,
  deleteObjectByKey,
  deleteObjectByPublicUrl,
  warnPublicBaseIfMisconfigured,
};
