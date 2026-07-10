import Constants from 'expo-constants';
import { Platform } from 'react-native';

/** Used when no env/extra is set (release) or dev heuristics do not apply — keeps phones off bare localhost. */
const DEFAULT_PUBLIC_API = 'https://cool-cherry-4806.fly.dev';

/** Local API port when `client/.env` omits a port (this repo uses 3009 for mobile dev). */
const DEFAULT_DEV_API_PORT = 3009;

/** Common local Circle API ports (server default 3004; this repo often uses 3009). */
const LOCAL_API_PORT_CANDIDATES = [3004, DEFAULT_DEV_API_PORT] as const;

function isProductionApiHost(hostname: string): boolean {
  const h = hostname.trim().toLowerCase();
  if (!h) return false;
  if (h === 'localhost' || h === '127.0.0.1') return false;
  return /\.fly\.dev$/i.test(h) || /thecircleplatform\.org$/i.test(h);
}

function devCircleApiPort(): number {
  for (const raw of [process.env.EXPO_PUBLIC_CIRCLE_API_URL, process.env.EXPO_PUBLIC_SOCKET_URL]) {
    const v = raw?.trim();
    if (!v) continue;
    try {
      const u = new URL(v);
      // Bundled desktop bakes in fly.dev — do not treat https default port as local API port.
      if (isProductionApiHost(u.hostname)) continue;
      if (u.port) return Number(u.port);
      return u.protocol === 'https:' ? 443 : 80;
    } catch {
      continue;
    }
  }
  return DEFAULT_DEV_API_PORT;
}

function devLocalApiUrl(host: string): string {
  const h = host.trim() || '127.0.0.1';
  return `http://${h}:${devCircleApiPort()}`;
}

/** Native WebView2 virtual hosts — always use same-machine API, never baked Fly URL. */
function isNativeDesktopVirtualHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  return (
    h === 'circle.local' ||
    h === 'circle-admin.local' ||
    h === 'circle-admin-secure.local'
  );
}

function nativeDesktopLocalApiUrl(): string {
  const explicitApiUrl = process.env.EXPO_PUBLIC_CIRCLE_API_URL?.trim();
  if (explicitApiUrl) {
    try {
      const u = new URL(explicitApiUrl);
      if (!isProductionApiHost(u.hostname)) {
        return explicitApiUrl.replace(/\/+$/, '');
      }
    } catch {
      /* fall through */
    }
  }
  return devLocalApiUrl('127.0.0.1');
}

function isPrivateLanHost(host: string): boolean {
  const h = host.trim().toLowerCase();
  if (!h || h === 'localhost' || h === '127.0.0.1' || h === '10.0.2.2') return false;
  if (/^192\.168\./.test(h) || /^10\./.test(h)) return true;
  const m = /^172\.(\d+)\./.exec(h);
  if (m) {
    const second = Number(m[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

/** Android dev: USB adb reverse → 127.0.0.1; LAN Metro → PC IP; emulator → 10.0.2.2 */
function androidDevApiHost(): string {
  const packager = devPackagerHostname();
  if (packager === 'localhost' || packager === '127.0.0.1') return '127.0.0.1';
  if (packager && isPrivateLanHost(packager)) return packager;
  return '10.0.2.2';
}

/** iOS dev: Simulator → localhost; device on LAN → Mac/PC IP from Metro */
function iosDevApiHost(): string {
  const packager = devPackagerHostname();
  if (packager && isPrivateLanHost(packager)) return packager;
  if (packager === 'localhost' || packager === '127.0.0.1') return '127.0.0.1';
  return 'localhost';
}

function forceLocalApi(): boolean {
  const raw = process.env.EXPO_PUBLIC_FORCE_LOCAL_API?.trim().toLowerCase();
  const wantsLocal = raw === '1' || raw === 'true' || raw === 'yes';
  if (!wantsLocal) return false;
  if (Platform.OS !== 'web' || typeof window === 'undefined') return true;
  const host = String(window.location.hostname || '').toLowerCase();
  const isLocalHost = host === 'localhost' || host === '127.0.0.1';
  // Never force localhost API for deployed web origins.
  return isLocalHost;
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
 * Base URL for REST + Socket.IO.
 * Prefer Metro-inlined `EXPO_PUBLIC_*` first so client/.env wins over a stale embedded manifest
 * (`Constants.expoConfig.extra.circleApiBaseUrl` can lag behind on web until cache is cleared).
 * Falls back to `extra.circleApiBaseUrl` from app.config.js, then dev heuristics.
 *
 * Kept separate from `voiceSend.ts` so web does not import `expo-file-system` (native-only) at startup.
 */
export function circleApiBaseUrl() {
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = String(window.location.hostname || '').toLowerCase();
    if (isNativeDesktopVirtualHost(host)) {
      return nativeDesktopLocalApiUrl();
    }
    if (host === 'localhost' || host === '127.0.0.1') {
      const raw = process.env.EXPO_PUBLIC_FORCE_LOCAL_API?.trim().toLowerCase();
      // During localhost web dev, default to local API unless explicitly turned off.
      if (raw !== '0' && raw !== 'false' && raw !== 'no') {
        const explicitApiUrl = process.env.EXPO_PUBLIC_CIRCLE_API_URL?.trim();
        if (explicitApiUrl) {
          return normalizeWebApiBase(explicitApiUrl, { fromExplicitUserEnv: true });
        }
        const explicitSocketUrl = process.env.EXPO_PUBLIC_SOCKET_URL?.trim();
        if (explicitSocketUrl) {
          return normalizeWebApiBase(explicitSocketUrl, { fromExplicitUserEnv: true });
        }
        return devLocalApiUrl('localhost');
      }
    }
  }

  if (forceLocalApi()) {
    if (Platform.OS === 'android') {
      return devLocalApiUrl(androidDevApiHost());
    }
    if (Platform.OS === 'ios') {
      return devLocalApiUrl(iosDevApiHost());
    }
    return devLocalApiUrl('localhost');
  }

  const explicitApiUrl = process.env.EXPO_PUBLIC_CIRCLE_API_URL?.trim();
  if (explicitApiUrl) {
    const resolved = resolveExplicitApiUrlForDevice(explicitApiUrl);
    return normalizeWebApiBase(resolved, { fromExplicitUserEnv: true });
  }
  const explicitSocketUrl = process.env.EXPO_PUBLIC_SOCKET_URL?.trim();
  if (explicitSocketUrl) {
    const resolved = resolveExplicitApiUrlForDevice(explicitSocketUrl);
    return normalizeWebApiBase(resolved, { fromExplicitUserEnv: true });
  }

  const fromExtra = Constants.expoConfig?.extra?.circleApiBaseUrl;
  if (typeof fromExtra === 'string' && fromExtra.trim()) {
    const normalized = normalizeWebApiBase(fromExtra.trim());
    // Expo web dev: `extra.circleApiBaseUrl` often points at production, which may not ship newest API
    // routes yet — same-machine API is almost always what you want when the page is opened from a dev host.
    if (
      typeof __DEV__ !== 'undefined' &&
      __DEV__ &&
      Platform.OS === 'web' &&
      typeof window !== 'undefined' &&
      !process.env.EXPO_PUBLIC_CIRCLE_API_URL?.trim() &&
      !process.env.EXPO_PUBLIC_SOCKET_URL?.trim()
    ) {
      const pageHost = String(window.location.hostname || '').toLowerCase();
      const devWebPage =
        pageHost === 'localhost' ||
        pageHost === '127.0.0.1' ||
        /^192\.168\./.test(pageHost) ||
        /^10\./.test(pageHost) ||
        /^172\.(1[6-9]|2\d|3[01])\./.test(pageHost);
      if (
        devWebPage &&
        (normalized === DEFAULT_PUBLIC_API || /thecircleplatform\.org/i.test(normalized))
      ) {
        const ph = devPackagerHostname();
        if (ph && ph !== 'localhost' && ph !== '127.0.0.1') return devLocalApiUrl(ph);
        return devLocalApiUrl('localhost');
      }
    }
    return normalized;
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = devPackagerHostname();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      return devLocalApiUrl(host);
    }
    // Physical device + USB: bundler host is 127.0.0.1 — adb reverse tcp:<apiPort> tcp:<apiPort>.
    if (
      Platform.OS === 'android' &&
      host &&
      (host === 'localhost' || host === '127.0.0.1')
    ) {
      return devLocalApiUrl('127.0.0.1');
    }
    if (Platform.OS === 'android') {
      return devLocalApiUrl(androidDevApiHost());
    }
    if (Platform.OS === 'ios') {
      return devLocalApiUrl(iosDevApiHost());
    }
    if (Platform.OS === 'web') {
      return devLocalApiUrl('localhost');
    }
    return devLocalApiUrl('localhost');
  }

  return DEFAULT_PUBLIC_API;
}

/**
 * Web: if the base URL points at localhost:3004, it is usually Metro — not the Circle API — when the value
 * came from app.json `extra` or other implicit defaults. In that case we fall back to the public API host.
 * When the developer sets EXPO_PUBLIC_CIRCLE_API_URL / EXPO_PUBLIC_SOCKET_URL explicitly, we never rewrite
 * so `http://localhost:3004` can target a local Circle server (e.g. new admin routes during web dev).
 */
/** On a physical device, 127.0.0.1 only works with adb reverse — use Metro LAN host when available. */
function resolveExplicitApiUrlForDevice(url: string): string {
  if (Platform.OS === 'web') return url;
  try {
    const u = new URL(url);
    const loopback = u.hostname === '127.0.0.1' || u.hostname === 'localhost';
    if (!loopback) return url;
    const packager = devPackagerHostname();
    if (packager && packager !== '127.0.0.1' && packager !== 'localhost') {
      return devLocalApiUrl(packager);
    }
    return url;
  } catch {
    return url;
  }
}

function normalizeWebApiBase(url: string, opts?: { fromExplicitUserEnv?: boolean }): string {
  if (opts?.fromExplicitUserEnv) return url;
  if (Platform.OS !== 'web') return url;
  try {
    const u = new URL(url);
    const devPort = String(devCircleApiPort());
    const isLocalApi =
      (u.hostname === 'localhost' || u.hostname === '127.0.0.1') &&
      (u.port === devPort || u.port === '3004');
    if (!isLocalApi) return url;
    const pageIsLocal =
      typeof window !== 'undefined' &&
      (window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1');
    if (pageIsLocal) return url;
    return DEFAULT_PUBLIC_API;
  } catch {
    /* keep original */
  }
  return url;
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
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    const host = String(window.location.hostname || '').toLowerCase();
    if (isNativeDesktopVirtualHost(host)) {
      return circleApiUrlLooksLocalDev();
    }
  }
  return typeof __DEV__ !== 'undefined' && __DEV__ && circleApiUrlLooksLocalDev();
}

/** True when running inside the native desktop WebView2 shell. */
export function isCircleDesktopWeb(): boolean {
  return (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    String(window.location.hostname || '').toLowerCase() === 'circle.local'
  );
}

/** Circle Admin desktop shells (CircleAdmin.exe / CircleAdminSecure.exe). */
export function isAdminDesktopWeb(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  const h = String(window.location.hostname || '').toLowerCase();
  return h === 'circle-admin.local' || h === 'circle-admin-secure.local';
}

/** Any native WebView2 virtual host (consumer or admin). */
export function isNativeDesktopWeb(): boolean {
  return isCircleDesktopWeb() || isAdminDesktopWeb();
}

/**
 * Local/dev fallback hosts to try when EXPO_PUBLIC_CIRCLE_API_URL points to a non-local backend
 * that does not expose the latest dev-only endpoints yet.
 */
export function localCircleApiFallbackCandidates(currentBase?: string): string[] {
  const out = new Set<string>();
  const current = String(currentBase || '').trim();

  const ports = new Set<number>(LOCAL_API_PORT_CANDIDATES);
  ports.add(devCircleApiPort());

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = devPackagerHostname();
    if (host && host !== 'localhost' && host !== '127.0.0.1') {
      for (const port of ports) out.add(`http://${host}:${port}`);
    }
  }

  for (const port of ports) {
    out.add(`http://localhost:${port}`);
    out.add(`http://127.0.0.1:${port}`);
    if (Platform.OS === 'android') {
      out.add(`http://10.0.2.2:${port}`);
      const androidHost = androidDevApiHost();
      if (androidHost !== '10.0.2.2' && androidHost !== '127.0.0.1') {
        out.add(`http://${androidHost}:${port}`);
      }
    }
    if (Platform.OS === 'ios') {
      const iosHost = iosDevApiHost();
      if (iosHost !== 'localhost') out.add(`http://${iosHost}:${port}`);
    }
  }

  if (current) out.delete(current);
  return [...out];
}

/**
 * `Image` / `<img>` need an absolute URL. Some APIs return path-only public URLs
 * (e.g. `/media/...`) which break on web and fall back to placeholder avatars.
 */
export function resolveAbsoluteCircleMediaUrl(uri: string | null | undefined): string | null {
  const u = typeof uri === 'string' ? uri.trim() : '';
  if (!u) return null;
  if (/^data:/i.test(u)) return u;
  if (/^https?:\/\//i.test(u)) return u;
  if (u.startsWith('//')) {
    try {
      if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.protocol) {
        return `${window.location.protocol}${u}`;
      }
    } catch {
      /* ignore */
    }
    return `https:${u}`;
  }
  if (u.startsWith('/')) {
    const base = circleApiBaseUrl().replace(/\/+$/, '');
    return `${base}${u}`;
  }
  return u;
}
