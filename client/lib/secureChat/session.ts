import { autoLockMs, type AutoLockDuration, type SecureChatKey } from './types';

type UnlockScope = 'app' | SecureChatKey | '*';

type SessionEntry = {
  scope: UnlockScope;
  expiresAt: number;
};

const sessions = new Map<UnlockScope, SessionEntry>();

let appLocked = true;
let failedAttempts = 0;
let lockoutUntil = 0;

export function isLockoutActive(): boolean {
  return Date.now() < lockoutUntil;
}

export function recordFailedAttempt(): void {
  failedAttempts += 1;
  if (failedAttempts >= 5) {
    lockoutUntil = Date.now() + 30_000;
    failedAttempts = 0;
  }
}

export function clearFailedAttempts(): void {
  failedAttempts = 0;
  lockoutUntil = 0;
}

export function setAppLocked(locked: boolean): void {
  appLocked = locked;
  if (locked) {
    sessions.clear();
    sessions.delete('app');
  }
}

export function isAppLocked(): boolean {
  return appLocked;
}

export function grantUnlock(
  scope: UnlockScope,
  duration: AutoLockDuration,
  customSec?: number
): void {
  clearFailedAttempts();
  const ms = autoLockMs(duration, customSec);
  const expiresAt = ms === Number.POSITIVE_INFINITY ? Number.MAX_SAFE_INTEGER : Date.now() + ms;
  sessions.set(scope, { scope, expiresAt });
  if (scope === 'app' || scope === '*') {
    appLocked = false;
    sessions.set('*', { scope: '*', expiresAt });
  }
}

export function revokeUnlock(scope?: UnlockScope): void {
  if (!scope) {
    sessions.clear();
    appLocked = true;
    return;
  }
  sessions.delete(scope);
  if (scope === 'app' || scope === '*') {
    appLocked = true;
    sessions.delete('*');
  }
}

export function revokeAllUnlocks(): void {
  sessions.clear();
  appLocked = true;
}

function entryValid(entry: SessionEntry | undefined): boolean {
  if (!entry) return false;
  if (Date.now() > entry.expiresAt) {
    sessions.delete(entry.scope);
    return false;
  }
  return true;
}

export function isUnlocked(chatKey?: SecureChatKey): boolean {
  if (isLockoutActive()) return false;
  if (!chatKey) {
    return entryValid(sessions.get('*')) || entryValid(sessions.get('app')) || !appLocked;
  }
  if (entryValid(sessions.get('*'))) return true;
  if (entryValid(sessions.get(chatKey))) return true;
  if (entryValid(sessions.get('app')) && !appLocked) return true;
  return false;
}

export function touchSession(chatKey?: SecureChatKey, duration?: AutoLockDuration, customSec?: number): void {
  if (chatKey && isUnlocked(chatKey)) {
    const entry = sessions.get(chatKey);
    if (entry && duration) {
      grantUnlock(chatKey, duration, customSec);
    }
  }
}

export function pruneExpiredSessions(): void {
  for (const [k, v] of sessions.entries()) {
    if (Date.now() > v.expiresAt) sessions.delete(k);
  }
  if (sessions.size === 0) appLocked = true;
}
