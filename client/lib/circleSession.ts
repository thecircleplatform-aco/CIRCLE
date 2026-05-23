import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

import { circleApiBaseUrl } from './circleApiEnv';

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
  STORAGE_GENDER,
  STORAGE_COUNTRY,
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

export async function ensureSession(displayName?: string): Promise<CircleSession> {
  const stored = await loadStoredAuth();
  if (stored.accessToken && stored.userId && stored.chatId) {
    const name =
      (displayName ?? stored.displayName ?? 'Circle user').trim().slice(0, 64) || 'Circle user';
    return {
      userId: stored.userId,
      displayName: name,
      chatId: stored.chatId,
      accessToken: stored.accessToken,
      refreshToken: stored.refreshToken,
      circleId: stored.circleId,
      email: stored.email,
      isVerified: stored.isVerified,
      requiresCompletion: stored.requiresCompletion,
      needsOnboarding: stored.needsOnboarding,
      avatarUrl: stored.avatarUrl,
      gender: stored.gender,
      country: stored.country,
    };
  }

  let { userId, displayName: storedName } = await loadStoredUser();
  if (!userId) {
    userId = Crypto.randomUUID();
    await AsyncStorage.setItem(STORAGE_USER, userId);
  }
  const name = (displayName ?? storedName ?? 'Circle user').trim().slice(0, 64) || 'Circle user';
  await AsyncStorage.setItem(STORAGE_NAME, name);

  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/session`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ userId, displayName: name }),
  });
  if (!res.ok) {
    const t = await res.text();
    throw new Error(t || `session HTTP ${res.status}`);
  }
  const data = (await res.json()) as {
    ok?: boolean;
    userId?: string;
    displayName?: string;
    chatId?: string;
  };
  if (!data.userId || !data.chatId) {
    throw new Error('Bad session response');
  }
  await AsyncStorage.setItem(STORAGE_CHAT, data.chatId);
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
  if (memoryAccessToken) {
    h.Authorization = `Bearer ${memoryAccessToken}`;
  }
  return h;
}
