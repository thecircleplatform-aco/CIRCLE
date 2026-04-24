/**
 * Ensures client/.env is applied before Metro inlines EXPO_PUBLIC_* and before `extra` is read.
 * Run the app from the `client` folder (`npm start`), or use repo-root `npm start` which forwards here.
 */
const fs = require('fs');
const path = require('path');

function loadEnvFile() {
  const envPath = path.join(__dirname, '.env');
  if (!fs.existsSync(envPath)) return;
  const raw = fs.readFileSync(envPath, 'utf8');
  for (const line of raw.split(/\r?\n/)) {
    const t = line.trim();
    if (!t || t.startsWith('#')) continue;
    const i = t.indexOf('=');
    if (i <= 0) continue;
    const k = t.slice(0, i).trim();
    let v = t.slice(i + 1).trim();
    if (
      (v.startsWith('"') && v.endsWith('"')) ||
      (v.startsWith("'") && v.endsWith("'"))
    ) {
      v = v.slice(1, -1);
    }
    // Always prefer values from client/.env so local dev wins over stale shell / user env
    // (e.g. EXPO_PUBLIC_FORCE_LOCAL_API=true left in the environment would otherwise force localhost:3004).
    process.env[k] = v;
  }
}

loadEnvFile();

const appJson = require('./app.json');

/** Production Circle API (Fly). Override with EXPO_PUBLIC_CIRCLE_API_URL in client/.env for local dev. */
const DEFAULT_CIRCLE_API_URL = 'https://status.thecircleplatform.org';

const apiFromEnv = (
  process.env.EXPO_PUBLIC_CIRCLE_API_URL ||
  process.env.EXPO_PUBLIC_SOCKET_URL ||
  ''
).trim();

const easProjectId = (process.env.EAS_PROJECT_ID || '').trim();

module.exports = {
  expo: {
    ...appJson.expo,
    extra: {
      ...(appJson.expo.extra || {}),
      /** Baked into the dev client / release; matches voiceSend fallback when unset */
      circleApiBaseUrl: apiFromEnv || DEFAULT_CIRCLE_API_URL,
      realtimeVoiceWorkerUrl:
        (process.env.EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL || '').trim() || null,
      eas: {
        ...(appJson.expo.extra && appJson.expo.extra.eas ? appJson.expo.extra.eas : {}),
        ...(easProjectId ? { projectId: easProjectId } : {}),
      },
    },
  },
};
