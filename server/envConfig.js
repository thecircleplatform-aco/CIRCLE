/**
 * Central environment access for the Circle API server.
 * Copy `server/.env.example` → `server/.env` and fill values (never commit `.env`).
 */

function trim(s) {
  if (s == null) return '';
  return String(s).trim();
}

/** Strip wrapping quotes from .env / Fly secrets (common copy-paste mistake). */
function trimEnvValue(raw) {
  let s = trim(raw);
  if (!s) return '';
  if ((s.startsWith('"') && s.endsWith('"')) || (s.startsWith("'") && s.endsWith("'"))) {
    s = s.slice(1, -1).trim();
  }
  return s;
}

function firstEnv(...names) {
  for (const n of names) {
    const v = trimEnvValue(process.env[n]);
    if (v) return v;
  }
  return '';
}

function parseCsvList(raw) {
  return trim(raw)
    .split(',')
    .map((x) => x.trim())
    .filter(Boolean);
}

function intEnv(name, fallback) {
  const n = Number(process.env[name]);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Public HTTPS origin; strip trailing slashes (voice worker root). */
function normalizePublicOriginUrl(raw) {
  const s = trim(raw);
  if (!s) return '';
  return s.replace(/\/+$/, '');
}

function loadServerEnv() {
  const nodeEnv = trim(process.env.NODE_ENV) || 'development';
  const isProd = nodeEnv === 'production';

  const jwtSecret = trim(process.env.JWT_SECRET || process.env.CIRCLE_JWT_SECRET);
  const jwtRefreshSecret = trim(process.env.JWT_REFRESH_SECRET);

  return {
    nodeEnv,
    isProd,
    port: intEnv('PORT', 3004),
    databaseUrl: trim(process.env.DATABASE_URL),
    jwtSecret: jwtSecret || null,
    jwtRefreshSecret: jwtRefreshSecret || null,
    corsOriginsList: parseCsvList(process.env.CORS_ORIGINS),
    forceHttps: String(process.env.FORCE_HTTPS || '').toLowerCase() === 'true',
    publicAppUrl: trim(process.env.PUBLIC_APP_URL),
    publicApiUrl: trim(process.env.PUBLIC_API_URL),
    publicHomepageConfigJson: trim(process.env.PUBLIC_HOMEPAGE_CONFIG_JSON),
    adminEmailAllowlist: trim(process.env.ADMIN_EMAIL_ALLOWLIST),
    /** Dev only: any signed-in user is treated as admin + superadmin (never in production). */
    adminDevMode:
      !isProd &&
      ['true', '1', 'yes'].includes(String(process.env.ADMIN_DEV_MODE || '').toLowerCase()),
    r2: {
      accountId: trim(process.env.R2_ACCOUNT_ID),
      accessKeyId: trim(process.env.R2_ACCESS_KEY_ID),
      secretAccessKey: trim(process.env.R2_SECRET_ACCESS_KEY),
      bucketName: trim(process.env.R2_BUCKET_NAME),
      publicBaseUrl: trim(process.env.R2_PUBLIC_BASE_URL),
    },
    deepseek: {
      apiKey: firstEnv('DEEPSEEK_API_KEY', 'DEEPSEEK_KEY'),
      timeoutMs: intEnv('DEEPSEEK_TIMEOUT_MS', 20000),
      translateModel: trim(process.env.DEEPSEEK_TRANSLATE_MODEL) || 'deepseek-chat',
      companionModel: trim(process.env.DEEPSEEK_COMPANION_MODEL) || 'deepseek-chat',
    },
    circleAi: {
      modelsUrl: trim(process.env.CIRCLE_AI_MODELS_URL),
      timeoutMs: intEnv('CIRCLE_AI_TIMEOUT_MS', 120000),
      enabled: String(process.env.CIRCLE_AI_ENABLED || 'true').toLowerCase() !== 'false',
      /** When true, translation uses local NLLB (slow on weak CPUs). Default: DeepSeek for speed. */
      translateUseLocal:
        String(process.env.CIRCLE_AI_TRANSLATE_USE_LOCAL || '').toLowerCase() === 'true',
    },
    gemini: {
      apiKey: firstEnv('GEMINI_API_KEY', 'GOOGLE_API_KEY', 'GOOGLE_GEMINI_API_KEY'),
      model: trim(process.env.GEMINI_MODEL) || 'gemini-2.0-flash',
      timeoutMs: intEnv('GEMINI_TIMEOUT_MS', 60000),
    },
    /** Same value as Expo `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` — set via Fly secrets for one source of truth. */
    realtimeVoiceWorkerUrl: normalizePublicOriginUrl(
      firstEnv('REALTIME_VOICE_WORKER_URL', 'EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL')
    ),
    smtp: {
      host: trim(process.env.SMTP_HOST),
      port: intEnv('SMTP_PORT', 587),
      secure: String(process.env.SMTP_SECURE || '').toLowerCase() === 'true',
      user: trim(process.env.SMTP_USER),
      pass: trim(process.env.SMTP_PASS),
      from: trim(process.env.SMTP_FROM),
    },
    payhere: {
      merchantId: trim(process.env.PAYHERE_MERCHANT_ID),
      merchantSecret: trim(process.env.PAYHERE_MERCHANT_SECRET),
      sandbox: String(process.env.PAYHERE_SANDBOX || '').toLowerCase() !== 'false',
      notifyUrl: trim(process.env.PAYHERE_NOTIFY_URL),
      returnUrl: trim(process.env.PAYHERE_RETURN_URL),
      cancelUrl: trim(process.env.PAYHERE_CANCEL_URL),
    },
  };
}

function getServerEnv() {
  return loadServerEnv();
}

function r2ConfiguredParts(e) {
  const r = e.r2;
  const fields = [
    ['R2_ACCOUNT_ID', r.accountId],
    ['R2_ACCESS_KEY_ID', r.accessKeyId],
    ['R2_SECRET_ACCESS_KEY', r.secretAccessKey],
    ['R2_BUCKET_NAME', r.bucketName],
    ['R2_PUBLIC_BASE_URL', r.publicBaseUrl],
  ];
  const set = fields.filter(([, v]) => v).map(([k]) => k);
  const missing = fields.filter(([, v]) => !v).map(([k]) => k);
  return { set, missing, allSet: set.length === 5, noneSet: set.length === 0 };
}

/**
 * Call once after `dotenv` loads `server/.env`. Throws on fatal misconfiguration.
 */
function assertServerEnv() {
  const e = getServerEnv();
  const problems = [];

  // In production, DATABASE_URL is required. In development, SQLite is used as fallback.
  if (!e.databaseUrl || e.databaseUrl.length < 12) {
    if (e.isProd) {
      problems.push('DATABASE_URL must be set to a PostgreSQL URL (e.g. Neon).');
    } else {
      console.log('[env] DATABASE_URL not set - will use SQLite for local development');
    }
  }

  if (e.isProd) {
    if (!e.jwtSecret || e.jwtSecret.length < 16) {
      problems.push('JWT_SECRET (or CIRCLE_JWT_SECRET) is required in production (min 16 characters).');
    }
  }

  const r2 = r2ConfiguredParts(e);
  if (!r2.allSet && !r2.noneSet) {
    console.warn(
      `[env] R2 is partially configured (set: ${r2.set.join(', ') || 'none'}; missing: ${r2.missing.join(
        ', '
      )}). Uploads will be disabled until all five R2_* variables are set.`
    );
  }

  if (!e.deepseek.apiKey) {
    console.warn(
      '[env] DEEPSEEK_API_KEY (or DEEPSEEK_KEY) is not set — translation / companion / AI Support text routes need it.'
    );
  }

  if (e.circleAi.enabled && !e.circleAi.modelsUrl) {
    console.log(
      '[env] CIRCLE_AI_MODELS_URL unset — testing mode: translation via DeepSeek; local models ready when you deploy circle-ai-models.'
    );
  } else if (e.circleAi.modelsUrl && !e.circleAi.translateUseLocal) {
    console.log(
      '[env] Sidecar configured; translation still uses DeepSeek until CIRCLE_AI_TRANSLATE_USE_LOCAL=true.'
    );
  }

  if (!e.gemini.apiKey) {
    console.warn(
      '[env] GEMINI_API_KEY (or GOOGLE_API_KEY / GOOGLE_GEMINI_API_KEY) is not set — Circle AI + photo support need it.'
    );
  }

  if (!e.realtimeVoiceWorkerUrl) {
    console.warn(
      '[env] REALTIME_VOICE_WORKER_URL (or EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL) is not set — voice rooms need the Worker URL on clients; API exposes it via GET /api/public/client-features when set.'
    );
  }

  if (problems.length) {
    const err = new Error(`Invalid server environment:\n- ${problems.join('\n- ')}`);
    err.code = 'BAD_ENV';
    throw err;
  }
}

module.exports = { getServerEnv, assertServerEnv, r2ConfiguredParts };
