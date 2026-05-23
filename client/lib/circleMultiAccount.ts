import AsyncStorage from '@react-native-async-storage/async-storage';
import { Alert, Platform } from 'react-native';

import {
  clearAuthBundle,
  loadStoredAuth,
  refreshAccessTokenIfStale,
  saveAuthBundle,
  setMemoryAccessToken,
  type CircleSession,
} from './circleSession';
import { setAuthSession } from '../hooks/useAuthStore';

/** Max Circle accounts one person may own (enforced client-side until server registry exists). */
export const MAX_ACCOUNTS_PER_PERSON = 5;
/** Max accounts that may be stored on this device at once. */
export const MAX_ACCOUNTS_ON_DEVICE = 2;

const STORAGE_SAVED = 'circle_saved_accounts_v1';
const STORAGE_PERSON_REGISTRY = 'circle_person_account_registry_v1';

export type SavedCircleAccount = {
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
  savedAt: number;
};

export type AccountLimitReason = 'device_full' | 'person_full';

export type AccountLimitCheck = { ok: true } | { ok: false; reason: AccountLimitReason };

/**
 * Server gaps (documented for backend follow-up):
 * - No API to list/link accounts for a person; person cap (5) is tracked locally only.
 * - No device-bound account slot API; device cap (2) uses AsyncStorage on this install.
 * - Account switch should ideally refresh tokens server-side and revoke stale device sessions.
 */

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((l) => l());
}

export function subscribeSavedCircleAccounts(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

let pendingNewAccountRegistration = false;

export function markPendingNewAccountRegistration() {
  pendingNewAccountRegistration = true;
}

export function consumePendingNewAccountRegistration(): boolean {
  const v = pendingNewAccountRegistration;
  pendingNewAccountRegistration = false;
  return v;
}

async function readJsonArray<T>(key: string): Promise<T[]> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as T[]) : [];
  } catch {
    return [];
  }
}

async function writeJsonArray(key: string, rows: unknown[]) {
  await AsyncStorage.setItem(key, JSON.stringify(rows));
}

export async function loadPersonRegistry(): Promise<string[]> {
  const ids = await readJsonArray<string>(STORAGE_PERSON_REGISTRY);
  return ids.filter((id) => typeof id === 'string' && id.length > 0);
}

async function addToPersonRegistry(userId: string) {
  const ids = await loadPersonRegistry();
  if (ids.includes(userId)) return;
  if (ids.length >= MAX_ACCOUNTS_PER_PERSON) return;
  await writeJsonArray(STORAGE_PERSON_REGISTRY, [...ids, userId]);
}

export async function listSavedAccounts(): Promise<SavedCircleAccount[]> {
  const rows = await readJsonArray<SavedCircleAccount>(STORAGE_SAVED);
  return rows
    .filter((r) => r?.userId && r.chatId && r.accessToken && r.refreshToken)
    .sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));
}

function bundleFromStored(
  s: Awaited<ReturnType<typeof loadStoredAuth>>
): Omit<SavedCircleAccount, 'savedAt'> | null {
  if (!s.userId || !s.chatId || !s.accessToken || !s.refreshToken) return null;
  return {
    userId: s.userId,
    displayName: (s.displayName || 'Circle user').trim().slice(0, 64) || 'Circle user',
    chatId: s.chatId,
    accessToken: s.accessToken,
    refreshToken: s.refreshToken,
    circleId: s.circleId,
    email: s.email,
    isVerified: s.isVerified,
    requiresCompletion: s.requiresCompletion,
    needsOnboarding: s.needsOnboarding,
    avatarUrl: s.avatarUrl,
    profileBannerUrl: s.profileBannerUrl,
    gender: s.gender,
    country: s.country,
  };
}

export function savedAccountToSession(row: SavedCircleAccount): Pick<
  CircleSession,
  | 'userId'
  | 'displayName'
  | 'chatId'
  | 'circleId'
  | 'email'
  | 'isVerified'
  | 'accessToken'
  | 'requiresCompletion'
  | 'needsOnboarding'
  | 'avatarUrl'
  | 'profileBannerUrl'
  | 'gender'
  | 'country'
> {
  return {
    userId: row.userId,
    displayName: row.displayName,
    chatId: row.chatId,
    circleId: row.circleId ?? null,
    email: row.email ?? null,
    isVerified: Boolean(row.isVerified),
    accessToken: row.accessToken,
    requiresCompletion: Boolean(row.requiresCompletion),
    needsOnboarding: Boolean(row.needsOnboarding),
    avatarUrl: row.avatarUrl ?? null,
    profileBannerUrl: row.profileBannerUrl ?? null,
    gender: row.gender ?? 'other',
    country: row.country ?? null,
  };
}

export async function upsertSavedAccount(
  bundle: Omit<SavedCircleAccount, 'savedAt'> & { savedAt?: number }
): Promise<void> {
  const rows = await listSavedAccounts();
  const savedAt = bundle.savedAt ?? Date.now();
  const next: SavedCircleAccount = { ...bundle, savedAt };
  const filtered = rows.filter((r) => r.userId !== bundle.userId);
  const merged = [next, ...filtered].slice(0, MAX_ACCOUNTS_ON_DEVICE);
  await writeJsonArray(STORAGE_SAVED, merged);
  await addToPersonRegistry(bundle.userId);
  emit();
}

export async function upsertSavedAccountFromCurrent(): Promise<void> {
  const s = await loadStoredAuth();
  const bundle = bundleFromStored(s);
  if (!bundle) return;
  await upsertSavedAccount(bundle);
}

export async function removeSavedAccount(userId: string | null | undefined): Promise<void> {
  if (!userId) return;
  const rows = await listSavedAccounts();
  const next = rows.filter((r) => r.userId !== userId);
  if (next.length === rows.length) return;
  await writeJsonArray(STORAGE_SAVED, next);
  emit();
}

export async function countDeviceAccountsIncludingCurrent(): Promise<number> {
  const saved = await listSavedAccounts();
  const s = await loadStoredAuth();
  const ids = new Set(saved.map((r) => r.userId));
  if (s.userId && s.accessToken && s.refreshToken) ids.add(s.userId);
  return ids.size;
}

export async function canAddAnotherAccountOnDevice(): Promise<AccountLimitCheck> {
  const count = await countDeviceAccountsIncludingCurrent();
  if (count >= MAX_ACCOUNTS_ON_DEVICE) return { ok: false, reason: 'device_full' };
  return { ok: true };
}

export async function canRegisterAnotherPersonAccount(): Promise<AccountLimitCheck> {
  const registry = await loadPersonRegistry();
  const s = await loadStoredAuth();
  const prospective = new Set(registry);
  if (s.userId) prospective.add(s.userId);
  if (prospective.size >= MAX_ACCOUNTS_PER_PERSON) return { ok: false, reason: 'person_full' };
  return { ok: true };
}

export function accountLimitMessage(reason: AccountLimitReason): string {
  if (reason === 'device_full') {
    return `This device can only keep ${MAX_ACCOUNTS_ON_DEVICE} accounts. Remove one before adding another.`;
  }
  return `You can have at most ${MAX_ACCOUNTS_PER_PERSON} Circle accounts.`;
}

export function showAccountLimitAlert(reason: AccountLimitReason) {
  Alert.alert('Account limit', accountLimitMessage(reason));
}

export async function switchToSavedAccount(userId: string): Promise<boolean> {
  const rows = await listSavedAccounts();
  const target = rows.find((r) => r.userId === userId);
  if (!target) return false;
  await upsertSavedAccountFromCurrent();
  await saveAuthBundle({
    userId: target.userId,
    displayName: target.displayName,
    chatId: target.chatId,
    accessToken: target.accessToken,
    refreshToken: target.refreshToken,
    circleId: target.circleId,
    email: target.email,
    isVerified: target.isVerified,
    requiresCompletion: target.requiresCompletion,
    needsOnboarding: target.needsOnboarding,
    avatarUrl: target.avatarUrl,
    profileBannerUrl: target.profileBannerUrl,
    gender: target.gender,
    country: target.country,
  });
  setMemoryAccessToken(target.accessToken);
  setAuthSession(savedAccountToSession(target));
  try {
    await refreshAccessTokenIfStale();
  } catch {
    /* stale refresh token — UI may retry login */
  }
  emit();
  return true;
}

/** Stash the active session, clear auth keys, and open registration (caller sets auth phase). */
export async function prepareNewAccountOnDevice(): Promise<AccountLimitCheck> {
  const device = await canAddAnotherAccountOnDevice();
  if (!device.ok) return device;
  const person = await canRegisterAnotherPersonAccount();
  if (!person.ok) return person;
  await upsertSavedAccountFromCurrent();
  await clearAuthBundle();
  setMemoryAccessToken(null);
  setAuthSession(null);
  markPendingNewAccountRegistration();
  emit();
  return { ok: true };
}
