import type { ChatRowKind } from '../../hooks/useChatListPreferencesStore';
import type { ChatMode } from '../chatRoute';

/** Stable key for a chat row in list + secure store. */
export type SecureChatKey = string;

export type SecureUnlockMethod =
  | 'biometric'
  | 'pin'
  | 'password'
  | 'none';

export type AutoLockDuration =
  | 'instant'
  | '30s'
  | '1m'
  | '5m'
  | '15m'
  | 'custom'
  | 'never';

export type SecureNotificationMode =
  | 'default'
  | 'hidden_preview'
  | 'hidden_sender'
  | 'silent'
  | 'secure_only';

export type ScreenshotPolicy = 'allow' | 'warn' | 'block';

export type SecureChatEntry = {
  enabled: boolean;
  /** Completely hidden from main list (vault). */
  hiddenFromList: boolean;
  /** Blur preview in list when locked. */
  blurPreview: boolean;
  unlockMethods: SecureUnlockMethod[];
  autoLock: AutoLockDuration;
  customAutoLockSec?: number;
  notificationMode: SecureNotificationMode;
  screenshotPolicy: ScreenshotPolicy;
  incognitoMode: boolean;
  secureMedia: boolean;
  blockDownloads: boolean;
  /** ISO timestamp when protection was enabled. */
  protectedAt?: string;
};

export type SecureChatGlobalSettings = {
  appLockEnabled: boolean;
  appAutoLock: AutoLockDuration;
  lockOnBackground: boolean;
  lockOnScreenOff: boolean;
  biometricPreferred: boolean;
  vaultGestureEnabled: boolean;
  defaultNotificationMode: SecureNotificationMode;
  defaultScreenshotPolicy: ScreenshotPolicy;
  /** Recovery email hint (never stores actual secret). */
  recoveryHint?: string;
  /** Whether secondary recovery was configured. */
  recoveryConfigured: boolean;
};

export type SecureChatPersistedBlob = {
  version: 1;
  chats: Record<SecureChatKey, SecureChatEntry>;
  global: SecureChatGlobalSettings;
};

export const DEFAULT_SECURE_ENTRY: SecureChatEntry = {
  enabled: false,
  hiddenFromList: false,
  blurPreview: true,
  unlockMethods: ['biometric'],
  autoLock: '1m',
  notificationMode: 'hidden_preview',
  screenshotPolicy: 'warn',
  incognitoMode: false,
  secureMedia: true,
  blockDownloads: false,
};

export const DEFAULT_GLOBAL_SETTINGS: SecureChatGlobalSettings = {
  appLockEnabled: false,
  appAutoLock: '1m',
  lockOnBackground: true,
  lockOnScreenOff: true,
  biometricPreferred: true,
  vaultGestureEnabled: true,
  defaultNotificationMode: 'hidden_preview',
  defaultScreenshotPolicy: 'warn',
  recoveryConfigured: false,
};

export function secureRowKindFromChatMode(mode: ChatMode): ChatRowKind {
  if (mode === 'dm') return 'private';
  if (mode === 'group') return 'group';
  if (mode === 'privateCircle') return 'privateCircle';
  return 'circle';
}

export function secureListRowIdFromChat(
  mode: ChatMode,
  targetId: string,
  chatId?: string | null
): string {
  const t = targetId.trim();
  if (mode === 'dm') return t.startsWith('dm:') ? t : `dm:${t}`;
  if (mode === 'group') {
    if (t.startsWith('group:')) return t;
    const id = (chatId ?? t).trim();
    return `group:${id}`;
  }
  if (mode === 'privateCircle') {
    return t.startsWith('private-circle:') ? t : `private-circle:${t}`;
  }
  return t;
}

export function secureKeyFor(kind: ChatRowKind, listRowId: string): SecureChatKey {
  if (kind === 'group') {
    const raw = listRowId.startsWith('group:') ? listRowId.slice(6) : listRowId;
    return `group:${raw}`;
  }
  return `${kind}:${listRowId}`;
}

export function autoLockMs(duration: AutoLockDuration, customSec?: number): number {
  switch (duration) {
    case 'instant':
      return 0;
    case '30s':
      return 30_000;
    case '1m':
      return 60_000;
    case '5m':
      return 300_000;
    case '15m':
      return 900_000;
    case 'custom':
      return Math.max(5, customSec ?? 60) * 1000;
    case 'never':
      return Number.POSITIVE_INFINITY;
    default:
      return 60_000;
  }
}

export const SECURE_NOTIFICATION_TITLE = 'Secure Circle Notification';
