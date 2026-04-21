import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Used when no env/extra is set (release) or dev heuristics do not apply — keeps phones off bare localhost. */
const DEFAULT_PUBLIC_API = 'https://status.thecircleplatform.org';

function forceLocalApi(): boolean {
  const raw = process.env.EXPO_PUBLIC_FORCE_LOCAL_API?.trim().toLowerCase();
  return raw === '1' || raw === 'true' || raw === 'yes';
}

/** Metro / Expo Go exposes the dev machine host (LAN IP). Physical devices cannot use localhost:3004. */
function devPackagerHostname(): string | null {
  const raw =
    Constants.expoConfig?.hostUri ??
    (Constants as { manifest?: { debuggerHost?: string } }).manifest?.debuggerHost;
  if (typeof raw !== 'string' || !raw.trim()) return null;
  const host = raw.split(':')[0]?.trim();
  if (!host) return null;
  return host;
}

/**
 * Base URL for REST + Socket.IO. Override with EXPO_PUBLIC_CIRCLE_API_URL when needed.
 * Also reads `expo.extra.circleApiBaseUrl` from app.config.js so the app still targets the
 * right server if Metro inlined stale env vars or the dev server was started from the wrong cwd.
 *
 * Kept separate from `voiceSend.ts` so web does not import `expo-file-system` (native-only) at startup.
 */
export function circleApiBaseUrl() {
  if (forceLocalApi()) {
    if (Platform.OS === 'android') {
      const host = devPackagerHostname();
      if (host === 'localhost' || host === '127.0.0.1') return 'http://127.0.0.1:3004';
      return 'http://10.0.2.2:3004';
    }
    return 'http://localhost:3004';
  }

  const fromExtra = Constants.expoConfig?.extra?.circleApiBaseUrl;
  if (typeof fromExtra === 'string' && fromExtra.trim()) {
    return fromExtra.trim();
  }

  const fromEnv =
    process.env.EXPO_PUBLIC_CIRCLE_API_URL?.trim() ||
    process.env.EXPO_PUBLIC_SOCKET_URL?.trim();
  if (fromEnv) return fromEnv;

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = devPackagerHostname();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return `http://${host}:3004`;
    }
    // Physical device + USB tunnel: bundler host is 127.0.0.1 — use adb reverse tcp:3004 tcp:3004.
    if (
      Platform.OS === 'android' &&
      host &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return 'http://127.0.0.1:3004';
    }
    // Android emulator: localhost inside the VM is the emulator, not the host.
    if (Platform.OS === 'android') {
      return 'http://10.0.2.2:3004';
    }
    // Expo web (`npm run web`, port 8003): default to the public API unless explicitly overridden
    // via EXPO_PUBLIC_CIRCLE_API_URL / app.config `extra.circleApiBaseUrl` or EXPO_PUBLIC_FORCE_LOCAL_API.
    if (Platform.OS === 'web') {
      return DEFAULT_PUBLIC_API;
    }
    // iOS simulator / native dev on the same machine as Metro.
    return 'http://localhost:3004';
  }

  return DEFAULT_PUBLIC_API;
}

/** True when the resolved API base is clearly a machine-local / LAN dev server (for UI copy). */
export function circleApiUrlLooksLocalDev(): boolean {
  let u: string;
  try {
    u = new URL(circleApiBaseUrl()).hostname.toLowerCase();
  } catch {
    u = circleApiBaseUrl().toLowerCase();
  }
  if (u === 'localhost' || u === '127.0.0.1' || u === '10.0.2.2') return true;
  if (/^192\.168\./.test(u) || /^10\./.test(u)) return true;
  const m = /^172\.(\d+)\./.exec(u);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/**
 * When true, auth/network error UI may show Metro / .env troubleshooting text.
 * Release builds must never show that copy — LAN or custom API hosts are common outside `__DEV__`.
 */
export function showCircleApiDevHintsInUi(): boolean {
  return typeof __DEV__ !== 'undefined' && __DEV__ && circleApiUrlLooksLocalDev();
}

/**
 * Local/dev fallback hosts to try when EXPO_PUBLIC_CIRCLE_API_URL points to a non-local backend
 * that does not expose the latest dev-only endpoints yet.
 */
export function localCircleApiFallbackCandidates(currentBase?: string): string[] {
  const out = new Set<string>();
  const current = String(currentBase || '').trim();

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = devPackagerHostname();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      out.add(`http://${host}:3004`);
    }
  }

  out.add('http://localhost:3004');
  out.add('http://127.0.0.1:3004');
  if (Platform.OS === 'android') out.add('http://10.0.2.2:3004');

  if (current) out.delete(current);
  return [...out];
}
