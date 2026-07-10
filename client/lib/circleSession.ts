import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';

const STORAGE_USER = 'circle_user_id_v1';
const STORAGE_NAME = 'circle_display_name_v1';
const STORAGE_CHAT = 'circle_chat_id_v1';
const STORAGE_ACCESS = 'circle_access_token_v1';
const STORAGE_REFRESH = 'circle_refresh_token_v1';
const STORAGE_CIRCLE_ID = 'circle_circle_id_v1';
const STORAGE_EMAIL = 'circle_email_v1';
const STORAGE_VERIFIED = 'circle_email_verified_v1';
const STORAGE_REQUIRES_COMPLETION = 'circle_requires_completion_v1';
const STORAGE_NEEDS_ONBOARDING = 'circle_needs_onboarding_v1';
const STORAGE_AVATAR_URL = 'circle_avatar_url_v1';
const STORAGE_PROFILE_BANNER_URL = 'circle_profile_banner_url_v1';
const STORAGE_GENDER = 'circle_gender_v1';
const STORAGE_COUNTRY = 'circle_country_v1';
const STORAGE_API_BASE = 'circle_api_base_v1';

/** In-memory token for API modules that call `sessionHeaders(userId)` without passing the token each time. */
let memoryAccessToken: string | null = null;

export function setMemoryAccessToken(token: string | null) {
  memoryAccessToken = token;
}

export function getMemoryAccessToken(): string | null {
  return memoryAccessToken;
}

export type CircleSession = {
  userId: string;
  displayName: string;
  chatId: string;
  accessToken?: string | null;
  refreshToken?: string | null;
  circleId?: string | null;
  email?: string | null;
  isVerified?: boolean;
  requiresCompletion?: boolean;
  needsOnboarding?: boolean;
  avatarUrl?: string | null;
  /** Cached from account center for instant You-tab cover before refetch. */
  profileBannerUrl?: string | null;
  gender?: 'male' | 'female' | 'other';
  country?: string | null;
};

export async function loadStoredUser(): Promise<{
  userId: string | null;
  displayName: string | null;
}> {
  const userId = await AsyncStorage.getItem(STORAGE_USER);
  const displayName = await AsyncStorage.getItem(STORAGE_NAME);
  return { userId, displayName };
}

export async function loadStoredAuth(): Promise<{
  userId: string | null;
  displayName: string | null;
  chatId: string | null;
  accessToken: string | null;
  refreshToken: string | null;
  circleId: string | null;
  email: string | null;
  isVerified: boolean;
  requiresCompletion: boolean;
  needsOnboarding: boolean;
  avatarUrl: string | null;
  profileBannerUrl: string | null;
  gender: 'male' | 'female' | 'other';
  country: string | null;
}> {
  const [
    userId,
    displayName,
    chatId,
    accessToken,
    refreshToken,
    circleId,
    email,
    verified,
    requiresCompletion,
    needsOnboarding,
    avatarUrl,
    profileBannerUrl,
    gender,
    country,
  ] = await Promise.all([
    AsyncStorage.getItem(STORAGE_USER),
    AsyncStorage.getItem(STORAGE_NAME),
    AsyncStorage.getItem(STORAGE_CHAT),
    AsyncStorage.getItem(STORAGE_ACCESS),
    AsyncStorage.getItem(STORAGE_REFRESH),
    AsyncStorage.getItem(STORAGE_CIRCLE_ID),
    AsyncStorage.getItem(STORAGE_EMAIL),
    AsyncStorage.getItem(STORAGE_VERIFIED),
    AsyncStorage.getItem(STORAGE_REQUIRES_COMPLETION),
    AsyncStorage.getItem(STORAGE_NEEDS_ONBOARDING),
    AsyncStorage.getItem(STORAGE_AVATAR_URL),
    AsyncStorage.getItem(STORAGE_PROFILE_BANNER_URL),
    AsyncStorage.getItem(STORAGE_GENDER),
    AsyncStorage.getItem(STORAGE_COUNTRY),
  ]);
  memoryAccessToken = accessToken;
  return {
    userId,
    displayName,
    chatId,
    accessToken,
    refreshToken,
    circleId: circleId || null,
    email: email || null,
    isVerified: verified === '1',
    requiresCompletion: requiresCompletion === '1',
    needsOnboarding: needsOnboarding === '1',
    avatarUrl: avatarUrl || null,
    profileBannerUrl: profileBannerUrl || null,
    gender: gender === 'male' || gender === 'female' ? gender : 'other',
    country: country?.trim() || null,
  };
}

export async function saveAuthBundle(s: {
  userId: string;
  displayName: string;
  chatId: string;
  accessToken: string;
  refreshToken: string;
  circleId?: string | null;
  email?: string | null;
  isVerified?: boolean;
  requiresCompletion?: boolean;
  needsOnboarding?: boolean;
  avatarUrl?: string | null;
  profileBannerUrl?: string | null;
  gender?: 'male' | 'female' | 'other';
  country?: string | null;
}) {
  await AsyncStorage.multiSet([
    [STORAGE_USER, s.userId],
    [STORAGE_NAME, s.displayName],
    [STORAGE_CHAT, s.chatId],
    [STORAGE_ACCESS, s.accessToken],
    [STORAGE_REFRESH, s.refreshToken],
    [STORAGE_CIRCLE_ID, s.circleId ?? ''],
    [STORAGE_EMAIL, s.email ?? ''],
    [STORAGE_VERIFIED, s.isVerified ? '1' : '0'],
    [STORAGE_REQUIRES_COMPLETION, s.requiresCompletion ? '1' : '0'],
    [STORAGE_NEEDS_ONBOARDING, s.needsOnboarding ? '1' : '0'],
    [STORAGE_AVATAR_URL, s.avatarUrl ?? ''],
    [STORAGE_PROFILE_BANNER_URL, s.profileBannerUrl ?? ''],
    [STORAGE_GENDER, s.gender ?? 'other'],
    [STORAGE_COUNTRY, s.country?.trim() ? s.country.trim().slice(0, 96) : ''],
  ]);
  memoryAccessToken = s.accessToken;
  try {
    await AsyncStorage.setItem(STORAGE_API_BASE, circleApiBaseUrl());
  } catch {
    /* ignore */
  }
  try {
    const { upsertSavedAccount } = await import('./circleMultiAccount');
    await upsertSavedAccount({
      userId: s.userId,
      displayName: s.displayName,
      chatId: s.chatId,
      accessToken: s.accessToken,
      refreshToken: s.refreshToken,
      circleId: s.circleId ?? null,
      email: s.email ?? null,
      isVerified: s.isVerified,
      requiresCompletion: s.requiresCompletion,
      needsOnboarding: s.needsOnboarding,
      avatarUrl: s.avatarUrl ?? null,
      profileBannerUrl: s.profileBannerUrl ?? null,
      gender: s.gender,
      country: s.country ?? null,
    });
  } catch {
    /* multi-account index is best-effort */
  }
}

/** Proactive access-token refresh so Cloudflare voice Worker (15m access JWT) still accepts Bearer tokens. */
const ACCESS_REFRESH_PADDING_MS = 120_000;

/** After a failed `/api/auth/refresh`, skip further refresh calls briefly to avoid console spam (401 loops). */
let refreshBackoffUntilMs = 0;

function noteRefreshFailure() {
  refreshBackoffUntilMs = Date.now() + 120_000;
}

function isRefreshBackoffActive(): boolean {
  return Date.now() < refreshBackoffUntilMs;
}

/** App-level listener so `App.js` can redirect to the sign-in screen when tokens are no longer valid. */
type AuthInvalidListener = () => void;
const authInvalidListeners = new Set<AuthInvalidListener>();

export function subscribeAuthInvalid(fn: AuthInvalidListener): () => void {
  authInvalidListeners.add(fn);
  return () => {
    authInvalidListeners.delete(fn);
  };
}

function isBadRefreshError(e: unknown): boolean {
  const msg = (e instanceof Error ? e.message : String(e || '')).toLowerCase();
  return /bad_refresh|invalid_token|unauthorized/.test(msg);
}

async function handleInvalidRefresh(): Promise<void> {
  try {
    await clearAuthBundle();
  } catch {
    /* ignore */
  }
  for (const l of Array.from(authInvalidListeners)) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

function accessTokenExpiresAtMs(token: string | null | undefined): number | null {
  if (!token || typeof token !== 'string') return null;
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    if (typeof atob !== 'function') return null;
    const json = atob(b64 + pad);
    const p = JSON.parse(json) as { exp?: number };
    if (typeof p.exp !== 'number') return null;
    return p.exp * 1000;
  } catch {
    return null;
  }
}

/**
 * When the user has a refresh token, refreshes the access token if it is missing/expired/near expiry.
 * Safe to call before Worker or other Bearer-only APIs that validate JWT expiry strictly.
 */
export async function refreshAccessTokenIfStale(): Promise<void> {
  const s = await loadStoredAuth();
  if (!s.refreshToken || !s.userId) return;
  if (isRefreshBackoffActive()) return;
  const expMs = accessTokenExpiresAtMs(s.accessToken);
  const now = Date.now();
  if (expMs != null && expMs > now + ACCESS_REFRESH_PADDING_MS) return;
  try {
    const { refreshSession } = await import('./authApi');
    const out = await refreshSession(s.refreshToken);
    await saveAuthBundle({
      userId: out.userId,
      displayName: out.displayName,
      chatId: out.chatId,
      accessToken: out.accessToken,
      refreshToken: out.refreshToken,
      circleId: out.circleId || null,
      email: out.email || null,
      isVerified: out.isVerified,
      requiresCompletion: out.requiresCompletion,
      needsOnboarding: out.needsOnboarding,
      avatarUrl: out.avatarUrl,
      gender: out.gender,
      country: out.country,
    });
    refreshBackoffUntilMs = 0;
  } catch (e) {
    noteRefreshFailure();
    if (isBadRefreshError(e)) {
      await handleInvalidRefresh();
    }
  }
}

/**
 * Always exchange the refresh token for a new access token (e.g. after Worker 401 when JWT secret
 * rotated or the access token was signed with a different key but `exp` is still valid).
 */
export async function refreshAccessTokenForced(): Promise<boolean> {
  const s = await loadStoredAuth();
  if (!s.refreshToken) return false;
  try {
    const { refreshSession } = await import('./authApi');
    const out = await refreshSession(s.refreshToken);
    await saveAuthBundle({
      userId: out.userId,
      displayName: out.displayName,
      chatId: out.chatId,
      accessToken: out.accessToken,
      refreshToken: out.refreshToken,
      circleId: out.circleId || null,
      email: out.email || null,
      isVerified: out.isVerified,
      requiresCompletion: out.requiresCompletion,
      needsOnboarding: out.needsOnboarding,
      avatarUrl: out.avatarUrl,
      gender: out.gender,
      country: out.country,
    });
    refreshBackoffUntilMs = 0;
    return true;
  } catch (e) {
    noteRefreshFailure();
    if (isBadRefreshError(e)) {
      await handleInvalidRefresh();
    }
    return false;
  }
}

const AUTH_STORAGE_KEYS = [
  STORAGE_USER,
  STORAGE_NAME,
  STORAGE_CHAT,
  STORAGE_ACCESS,
  STORAGE_REFRESH,
  STORAGE_CIRCLE_ID,
  STORAGE_EMAIL,
  STORAGE_VERIFIED,
  STORAGE_REQUIRES_COMPLETION,
  STORAGE_NEEDS_ONBOARDING,
  STORAGE_AVATAR_URL,
  STORAGE_PROFILE_BANNER_URL,
  STORAGE_GENDER,
  STORAGE_COUNTRY,
  STORAGE_API_BASE,
] as const;

/** Web: clear localStorage synchronously so AuthGate cannot read stale tokens on the next paint. */
function clearAuthStorageSyncWeb() {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return;
  for (const key of AUTH_STORAGE_KEYS) {
    try {
      localStorage.removeItem(key);
    } catch {
      /* */
    }
  }
}

export async function clearAuthBundle() {
  memoryAccessToken = null;
  clearAuthStorageSyncWeb();
  await AsyncStorage.multiRemove([...AUTH_STORAGE_KEYS]);
}

/** Clear local session keys and notify app shell — use for explicit sign-out. */
export async function signOutCircleLocal(userId?: string | null): Promise<void> {
  memoryAccessToken = null;
  clearAuthStorageSyncWeb();
  const { setAuthSession } = await import('../hooks/useAuthStore');
  setAuthSession(null);
  try {
    const { removeSavedAccount } = await import('./circleMultiAccount');
    await removeSavedAccount(userId);
  } catch {
    /* multi-account index is best-effort */
  }
  await AsyncStorage.multiRemove([...AUTH_STORAGE_KEYS]);
  for (const l of Array.from(authInvalidListeners)) {
    try {
      l();
    } catch {
      /* ignore */
    }
  }
}

function isAuthApiErrorMessage(msg: string): boolean {
  const m = msg.toLowerCase();
  return /invalid_token|unauthorized|bad_refresh|session_expired|sign.in again|http 401\b/.test(m);
}

/** When API host changes (local dev → Fly), drop stale JWTs so legacy user id can authenticate. */
async function reconcileSessionApiBase(): Promise<void> {
  const current = circleApiBaseUrl();
  let stored: string | null = null;
  try {
    stored = await AsyncStorage.getItem(STORAGE_API_BASE);
  } catch {
    stored = null;
  }
  if (!stored || stored === current) {
    try {
      await AsyncStorage.setItem(STORAGE_API_BASE, current);
    } catch {
      /* ignore */
    }
    return;
  }
  memoryAccessToken = null;
  try {
    await AsyncStorage.multiRemove([STORAGE_ACCESS, STORAGE_REFRESH]);
  } catch {
    /* ignore */
  }
  try {
    await AsyncStorage.setItem(STORAGE_API_BASE, current);
  } catch {
    /* ignore */
  }
}

/**
 * Prepare auth for chat API calls: ensure user row exists, refresh JWT if needed.
 */
export async function prepareChatApiSession(displayName?: string): Promise<CircleSession> {
  await reconcileSessionApiBase();
  const s = await ensureSession(displayName);
  setMemoryAccessToken(s.accessToken ?? null);
  await refreshAccessTokenIfStale();
  const fresh = await loadStoredAuth();
  if (fresh.userId && fresh.chatId) {
    return {
      userId: fresh.userId,
      displayName: (fresh.displayName ?? s.displayName ?? 'Circle user').trim().slice(0, 64) || 'Circle user',
      chatId: fresh.chatId,
      accessToken: fresh.accessToken,
      refreshToken: fresh.refreshToken,
      circleId: fresh.circleId,
      email: fresh.email,
      isVerified: fresh.isVerified,
      requiresCompletion: fresh.requiresCompletion,
      needsOnboarding: fresh.needsOnboarding,
      avatarUrl: fresh.avatarUrl,
      gender: fresh.gender,
      country: fresh.country,
    };
  }
  return s;
}

/** Retry once after refreshing tokens when the API rejects auth. */
export async function withChatApiAuthRetry<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn();
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e);
    if (!isAuthApiErrorMessage(msg)) throw e;
    const ok = await refreshAccessTokenForced();
    if (!ok) {
      await clearAuthBundle();
      throw new Error('session_expired');
    }
    return await fn();
  }
}

export async function ensureSession(displayName?: string): Promise<CircleSession> {
  await reconcileSessionApiBase();
  const stored = await loadStoredAuth();
  if (stored.userId && stored.chatId) {
    memoryAccessToken = stored.accessToken;
    if (stored.refreshToken) {
      await refreshAccessTokenIfStale();
    }
    const fresh = await loadStoredAuth();
    memoryAccessToken = fresh.accessToken;
    const name =
      (displayName ?? fresh.displayName ?? stored.displayName ?? 'Circle user').trim().slice(0, 64) ||
      'Circle user';
    return {
      userId: fresh.userId!,
      displayName: name,
      chatId: fresh.chatId!,
      accessToken: fresh.accessToken,
      refreshToken: fresh.refreshToken,
      circleId: fresh.circleId,
      email: fresh.email,
      isVerified: fresh.isVerified,
      requiresCompletion: fresh.requiresCompletion,
      needsOnboarding: fresh.needsOnboarding,
      avatarUrl: fresh.avatarUrl,
      gender: fresh.gender,
      country: fresh.country,
    };
  }

  let { userId, displayName: storedName } = await loadStoredUser();
  if (!userId) {
    userId = Crypto.randomUUID();
    await AsyncStorage.setItem(STORAGE_USER, userId);
  }
  const name = (displayName ?? storedName ?? 'Circle user').trim().slice(0, 64) || 'Circle user';
  await AsyncStorage.setItem(STORAGE_NAME, name);

  const primary = circleApiBaseUrl().replace(/\/+$/, '');
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  const seen = new Set<string>();
  let lastErr: Error | null = null;
  let data: {
    ok?: boolean;
    userId?: string;
    displayName?: string;
    chatId?: string;
  } | null = null;
  let sessionApiBase = primary;

  for (const base of bases) {
    const normalized = base.replace(/\/+$/, '');
    if (seen.has(normalized)) continue;
    seen.add(normalized);
    try {
      const res = await fetch(`${normalized}/api/session`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, displayName: name }),
      });
      if (!res.ok) {
        const t = await res.text();
        lastErr = new Error(t || `session HTTP ${res.status}`);
        continue;
      }
      const parsed = (await res.json()) as {
        ok?: boolean;
        userId?: string;
        displayName?: string;
        chatId?: string;
      };
      if (!parsed.userId || !parsed.chatId) {
        lastErr = new Error('Bad session response');
        continue;
      }
      data = parsed;
      sessionApiBase = normalized;
      break;
    } catch (e) {
      const msg = e instanceof Error ? e.message : String(e);
      if (/failed to fetch|network request failed|load failed|networkerror/i.test(msg)) {
        lastErr = new Error('network_unreachable');
      } else {
        lastErr = e instanceof Error ? e : new Error(msg);
      }
    }
  }

  if (!data?.userId || !data.chatId) {
    throw lastErr || new Error('network_unreachable');
  }

  await AsyncStorage.setItem(STORAGE_CHAT, data.chatId);
  try {
    await AsyncStorage.setItem(STORAGE_API_BASE, sessionApiBase);
  } catch {
    /* ignore */
  }
  memoryAccessToken = null;
  await AsyncStorage.removeItem(STORAGE_ACCESS);
  await AsyncStorage.removeItem(STORAGE_REFRESH);
  await AsyncStorage.removeItem(STORAGE_CIRCLE_ID);
  await AsyncStorage.removeItem(STORAGE_EMAIL);
  await AsyncStorage.removeItem(STORAGE_VERIFIED);
  return {
    userId: data.userId,
    displayName: data.displayName ?? name,
    chatId: data.chatId,
    accessToken: null,
    refreshToken: null,
    circleId: null,
    email: null,
    isVerified: false,
    requiresCompletion: false,
    needsOnboarding: false,
    avatarUrl: null,
    gender: 'other',
    country: null,
  };
}

/**
 * Decode refresh JWT payload without verifying the signature (labels “this device” in session list).
 */
export function getRefreshTokenSessionId(refreshToken: string | null | undefined): string | null {
  if (!refreshToken || typeof refreshToken !== 'string') return null;
  try {
    const parts = refreshToken.split('.');
    if (parts.length < 2) return null;
    const b64 = parts[1].replace(/-/g, '+').replace(/_/g, '/');
    const pad = b64.length % 4 === 0 ? '' : '='.repeat(4 - (b64.length % 4));
    if (typeof atob !== 'function') return null;
    const json = atob(b64 + pad);
    const p = JSON.parse(json) as { jti?: unknown };
    return typeof p.jti === 'string' ? p.jti : null;
  } catch {
    return null;
  }
}

export function sessionHeaders(userId: string): Record<string, string> {
  const h: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-Circle-User-Id': userId,
  };
  const token = memoryAccessToken;
  if (token) {
    const expMs = accessTokenExpiresAtMs(token);
    const usable = expMs == null || expMs > Date.now();
    if (usable) {
      h.Authorization = `Bearer ${token}`;
    }
  }
  return h;
}
