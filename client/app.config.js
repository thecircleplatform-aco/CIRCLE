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
    // Fly production web build sets EXPO_PUBLIC_* before `npm run build:web:pwa` — do not let .env revert them.
    if (process.env.FLY_WEB_PRODUCTION_BUILD === '1') {
      const flyLocked = new Set([
        'EXPO_PUBLIC_CIRCLE_API_URL',
        'EXPO_PUBLIC_SOCKET_URL',
        'EXPO_PUBLIC_FORCE_LOCAL_API',
      ]);
      if (flyLocked.has(k) && process.env[k]) continue;
    }
    // Local dev: prefer client/.env over stale shell env.
    process.env[k] = v;
  }
}

loadEnvFile();

const appJson = require('./app.json');

/** Production Circle API (Fly `*.fly.dev`). Override with EXPO_PUBLIC_CIRCLE_API_URL in client/.env for local dev. */
const DEFAULT_CIRCLE_API_URL = 'https://cool-cherry-4806.fly.dev';

const apiFromEnv = (
  process.env.EXPO_PUBLIC_CIRCLE_API_URL ||
  process.env.EXPO_PUBLIC_SOCKET_URL ||
  ''
).trim();

// Store / public builds: put the Expo project UUID in app.json → expo.extra.eas.projectId (not secret).
// Local dev / CI can override with EAS_PROJECT_ID or EXPO_PUBLIC_EAS_PROJECT_ID in the environment.
const easProjectIdFromAppJson = String(appJson.expo?.extra?.eas?.projectId || '').trim();
const easProjectId = (
  process.env.EAS_PROJECT_ID ||
  process.env.EXPO_PUBLIC_EAS_PROJECT_ID ||
  easProjectIdFromAppJson ||
  ''
).trim();

/** Must match `setNotificationChannelAsync('messages', …)` in `lib/circlePush.ts` and `channelId` in `server/pushService.js`. */
const NOTIFICATIONS_ANDROID_CHANNEL = 'messages';

const easProfile = String(process.env.EAS_BUILD_PROFILE || '').toLowerCase();
const apnsEntitlementMode = easProfile === 'production' ? 'production' : 'development';

function normalizeExpoPlugins(plugins) {
  const list = Array.isArray(plugins) ? plugins : [];
  return list.map((entry) => {
    if (entry === 'expo-notifications') {
      return [
        'expo-notifications',
        {
          icon: './assets/icon.png',
          color: '#229ED9',
          defaultChannel: NOTIFICATIONS_ANDROID_CHANNEL,
          sounds: [],
          enableBackgroundRemoteNotifications: true,
          mode: apnsEntitlementMode,
        },
      ];
    }
    if (Array.isArray(entry) && entry[0] === 'expo-notifications') {
      const prev = entry[1] && typeof entry[1] === 'object' ? entry[1] : {};
      return [
        'expo-notifications',
        {
          icon: './assets/icon.png',
          color: '#229ED9',
          defaultChannel: NOTIFICATIONS_ANDROID_CHANNEL,
          sounds: [],
          enableBackgroundRemoteNotifications: true,
          mode: apnsEntitlementMode,
          ...prev,
        },
      ];
    }
    return entry;
  });
}

module.exports = {
  expo: {
    ...appJson.expo,
    plugins: normalizeExpoPlugins(Array.isArray(appJson.expo.plugins) ? appJson.expo.plugins : []),
    extra: {
      ...(appJson.expo.extra || {}),
      /** Baked into the dev client / release; matches voiceSend fallback when unset */
      circleApiBaseUrl: apiFromEnv || DEFAULT_CIRCLE_API_URL,
      revenueCatApiKey:
        (process.env.EXPO_PUBLIC_REVENUECAT_API_KEY || '').trim() ||
        'test_ZylgyQgmlbYLmdLIHBvoUugsTzJ',
      revenueCatDisabled:
        process.env.EXPO_PUBLIC_REVENUECAT_DISABLED === 'true' ||
        process.env.EXPO_PUBLIC_REVENUECAT_DISABLED === '1',
      realtimeVoiceWorkerUrl:
        (process.env.EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL || '').trim() || null,
      eas: {
        ...(appJson.expo.extra && appJson.expo.extra.eas ? appJson.expo.extra.eas : {}),
        ...(easProjectId ? { projectId: easProjectId } : {}),
      },
    },
  },
};
