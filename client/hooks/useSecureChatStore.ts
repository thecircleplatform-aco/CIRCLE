import { create } from 'zustand/index.js';
import type { ChatRowKind } from './useChatListPreferencesStore';
import {
  DEFAULT_GLOBAL_SETTINGS,
  DEFAULT_SECURE_ENTRY,
  secureKeyFor,
  type AutoLockDuration,
  type SecureChatEntry,
  type SecureChatGlobalSettings,
  type SecureChatKey,
  type SecureNotificationMode,
  type ScreenshotPolicy,
  type SecureUnlockMethod,
} from '../lib/secureChat/types';
import {
  clearMemorySecrets,
  establishMasterSession,
  hasPasswordConfigured,
  hasPinConfigured,
  loadEncryptedBlob,
  restoreSessionFromStore,
  saveEncryptedBlob,
  setPasswordSecret,
  setPinSecret,
  setRecoverySecret,
  verifyPassword,
  verifyPin,
  verifyRecovery,
  wipeSecureChatStorage,
} from '../lib/secureChat/storage';
import {
  getBiometricCapability,
  promptBiometricUnlock,
  type BiometricCapability,
} from '../lib/secureChat/biometric';
import { secureErrorMessage } from '../lib/secureChat/crypto';
import {
  grantUnlock,
  isAppLocked,
  isLockoutActive,
  isUnlocked,
  recordFailedAttempt,
  revokeAllUnlocks,
  revokeUnlock,
  setAppLocked,
} from '../lib/secureChat/session';

type SecureChatState = {
  hydrated: boolean;
  vaultVisible: boolean;
  biometric: BiometricCapability | null;
  global: SecureChatGlobalSettings;
  chats: Record<SecureChatKey, SecureChatEntry>;
  /** In-memory unlock tracking mirrors session.ts */
  sessionVersion: number;

  hydrate: () => Promise<void>;
  refreshBiometric: () => Promise<void>;

  getEntry: (kind: ChatRowKind, listRowId: string) => SecureChatEntry;
  isProtected: (kind: ChatRowKind, listRowId: string) => boolean;
  isHiddenFromList: (kind: ChatRowKind, listRowId: string) => boolean;
  needsUnlock: (kind: ChatRowKind, listRowId: string) => boolean;
  isChatUnlocked: (kind: ChatRowKind, listRowId: string) => boolean;

  enableSecureChat: (
    kind: ChatRowKind,
    listRowId: string,
    patch: Partial<SecureChatEntry>
  ) => Promise<void>;
  disableSecureChat: (kind: ChatRowKind, listRowId: string) => Promise<void>;
  updateEntry: (
    kind: ChatRowKind,
    listRowId: string,
    patch: Partial<SecureChatEntry>
  ) => Promise<void>;
  updateGlobal: (patch: Partial<SecureChatGlobalSettings>) => Promise<void>;

  setupPin: (pin: string) => Promise<void>;
  setupPassword: (password: string) => Promise<void>;
  setupRecovery: (answer: string, hint?: string) => Promise<void>;

  unlockWithPin: (pin: string, chatKey?: SecureChatKey) => Promise<{ ok: boolean; error?: string }>;
  unlockWithPassword: (password: string, chatKey?: SecureChatKey) => Promise<{ ok: boolean; error?: string }>;
  unlockWithBiometric: (chatKey?: SecureChatKey) => Promise<{ ok: boolean; error?: string }>;
  unlockWithRecovery: (answer: string) => Promise<{ ok: boolean; error?: string }>;

  lockApp: () => void;
  lockChat: (kind: ChatRowKind, listRowId: string) => void;
  lockAll: () => void;
  toggleVault: () => void;

  resetSecureChat: () => Promise<void>;
  bumpSession: () => void;
};

async function persist(state: SecureChatState): Promise<void> {
  await saveEncryptedBlob({
    version: 1,
    chats: state.chats,
    global: state.global,
  });
}

export const useSecureChatStore = create<SecureChatState>((set, get) => ({
  hydrated: false,
  vaultVisible: false,
  biometric: null,
  global: { ...DEFAULT_GLOBAL_SETTINGS },
  chats: {},
  sessionVersion: 0,

  bumpSession: () => set((s) => ({ sessionVersion: s.sessionVersion + 1 })),

  hydrate: async () => {
    const bio = await getBiometricCapability();
    const restored = await restoreSessionFromStore();
    if (restored) {
      const blob = await loadEncryptedBlob();
      set({
        hydrated: true,
        biometric: bio,
        global: blob.global,
        chats: blob.chats,
        sessionVersion: get().sessionVersion + 1,
      });
      if (!blob.global.appLockEnabled) {
        setAppLocked(false);
        grantUnlock('app', 'never');
      }
      return;
    }
    set({
      hydrated: true,
      biometric: bio,
      global: { ...DEFAULT_GLOBAL_SETTINGS },
      chats: {},
    });
  },

  refreshBiometric: async () => {
    set({ biometric: await getBiometricCapability() });
  },

  getEntry: (kind, listRowId) => {
    const key = secureKeyFor(kind, listRowId);
    return get().chats[key] ?? { ...DEFAULT_SECURE_ENTRY };
  },

  isProtected: (kind, listRowId) => {
    const key = secureKeyFor(kind, listRowId);
    return Boolean(get().chats[key]?.enabled);
  },

  isHiddenFromList: (kind, listRowId) => {
    const key = secureKeyFor(kind, listRowId);
    const e = get().chats[key];
    return Boolean(e?.enabled && e.hiddenFromList);
  },

  needsUnlock: (kind, listRowId) => {
    if (!get().isProtected(kind, listRowId)) return false;
    const key = secureKeyFor(kind, listRowId);
    if (get().global.appLockEnabled && isAppLocked()) return true;
    return !isUnlocked(key);
  },

  isChatUnlocked: (kind, listRowId) => !get().needsUnlock(kind, listRowId),

  enableSecureChat: async (kind, listRowId, patch) => {
    const key = secureKeyFor(kind, listRowId);
    const prev = get().chats[key] ?? { ...DEFAULT_SECURE_ENTRY };
    const next: SecureChatEntry = {
      ...prev,
      ...patch,
      enabled: true,
      protectedAt: new Date().toISOString(),
    };
    set((s) => ({ chats: { ...s.chats, [key]: next } }));
    await persist(get());
    revokeUnlock(key);
    get().bumpSession();
  },

  disableSecureChat: async (kind, listRowId) => {
    const key = secureKeyFor(kind, listRowId);
    set((s) => {
      const chats = { ...s.chats };
      delete chats[key];
      return { chats };
    });
    await persist(get());
    revokeUnlock(key);
    get().bumpSession();
  },

  updateEntry: async (kind, listRowId, patch) => {
    const key = secureKeyFor(kind, listRowId);
    const prev = get().chats[key] ?? { ...DEFAULT_SECURE_ENTRY };
    set((s) => ({ chats: { ...s.chats, [key]: { ...prev, ...patch } } }));
    await persist(get());
    get().bumpSession();
  },

  updateGlobal: async (patch) => {
    set((s) => ({ global: { ...s.global, ...patch } }));
    await persist(get());
    get().bumpSession();
  },

  setupPin: async (pin) => {
    await setPinSecret(pin);
    await establishMasterSession(pin);
  },

  setupPassword: async (password) => {
    await setPasswordSecret(password);
    await establishMasterSession(password);
  },

  setupRecovery: async (answer, hint) => {
    await setRecoverySecret(answer);
    await get().updateGlobal({ recoveryConfigured: true, recoveryHint: hint });
  },

  unlockWithPin: async (pin, chatKey) => {
    if (isLockoutActive()) return { ok: false, error: secureErrorMessage('locked_out') };
    const ok = await verifyPin(pin);
    if (!ok) {
      recordFailedAttempt();
      return { ok: false, error: secureErrorMessage('wrong_pin') };
    }
    await establishMasterSession(pin);
    const blob = await loadEncryptedBlob();
    set({ global: blob.global, chats: blob.chats });
    const entry = chatKey ? blob.chats[chatKey] : undefined;
    const duration = entry?.autoLock ?? blob.global.appAutoLock;
    grantUnlock(chatKey ?? 'app', duration, entry?.customAutoLockSec);
    if (!blob.global.appLockEnabled) setAppLocked(false);
    get().bumpSession();
    return { ok: true };
  },

  unlockWithPassword: async (password, chatKey) => {
    if (isLockoutActive()) return { ok: false, error: secureErrorMessage('locked_out') };
    const ok = await verifyPassword(password);
    if (!ok) {
      recordFailedAttempt();
      return { ok: false, error: secureErrorMessage('wrong_password') };
    }
    await establishMasterSession(password);
    const blob = await loadEncryptedBlob();
    set({ global: blob.global, chats: blob.chats });
    const entry = chatKey ? blob.chats[chatKey] : undefined;
    const duration = entry?.autoLock ?? blob.global.appAutoLock;
    grantUnlock(chatKey ?? 'app', duration, entry?.customAutoLockSec);
    if (!blob.global.appLockEnabled) setAppLocked(false);
    get().bumpSession();
    return { ok: true };
  },

  unlockWithBiometric: async (chatKey) => {
    const bio = get().biometric ?? (await getBiometricCapability());
    if (!bio.available) {
      return { ok: false, error: secureErrorMessage('biometric_unavailable') };
    }
    const success = await promptBiometricUnlock('Unlock Circle Secure Chat');
    if (!success) {
      recordFailedAttempt();
      return { ok: false, error: secureErrorMessage('biometric_failed') };
    }
    const restored = await restoreSessionFromStore();
    if (restored) {
      const blob = await loadEncryptedBlob();
      set({ global: blob.global, chats: blob.chats });
    }
    const entry = chatKey ? get().chats[chatKey] : undefined;
    const duration = entry?.autoLock ?? get().global.appAutoLock;
    grantUnlock(chatKey ?? '*', duration, entry?.customAutoLockSec);
    setAppLocked(false);
    get().bumpSession();
    return { ok: true };
  },

  unlockWithRecovery: async (answer) => {
    const ok = await verifyRecovery(answer);
    if (!ok) {
      recordFailedAttempt();
      return { ok: false, error: secureErrorMessage('wrong_password') };
    }
    grantUnlock('*', '15m');
    setAppLocked(false);
    get().bumpSession();
    return { ok: true };
  },

  lockApp: () => {
    setAppLocked(true);
    revokeUnlock('app');
    get().bumpSession();
  },

  lockChat: (kind, listRowId) => {
    revokeUnlock(secureKeyFor(kind, listRowId));
    get().bumpSession();
  },

  lockAll: () => {
    revokeAllUnlocks();
    clearMemorySecrets();
    get().bumpSession();
  },

  toggleVault: () => set((s) => ({ vaultVisible: !s.vaultVisible })),

  resetSecureChat: async () => {
    await wipeSecureChatStorage();
    revokeAllUnlocks();
    set({
      chats: {},
      global: { ...DEFAULT_GLOBAL_SETTINGS },
      vaultVisible: false,
    });
    get().bumpSession();
  },
}));

export async function secureChatHasCredentials(): Promise<boolean> {
  const [pin, pw] = await Promise.all([hasPinConfigured(), hasPasswordConfigured()]);
  return pin || pw;
}
