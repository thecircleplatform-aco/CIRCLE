import AsyncStorage from '@react-native-async-storage/async-storage';

import type { NavTabId } from '../hooks/useNavigationStore';
import type { ParsedChatRoute } from './chatRoute';

const KEY_PREFIX = 'circle:app-shell-nav:v1:';

/** Phases safe to restore after a dev reload or cold start. */
export type PersistableAppPhase = 'home' | 'chat' | 'chatThread' | 'aiSupport';

export type PersistedShellNav = {
  activeTab: NavTabId;
  phase: PersistableAppPhase;
  chatRoute: ParsedChatRoute;
  threadMessageId?: string | null;
  savedAt: number;
};

const TABS: NavTabId[] = ['drops', 'explore', 'chats', 'mart', 'you'];
const PERSISTABLE: PersistableAppPhase[] = ['home', 'chat', 'chatThread', 'aiSupport'];

let memoryByUser = new Map<string, PersistedShellNav>();
/** One-shot snapshot consumed by App.js right after boot restores phase. */
let bootSnapshot: PersistedShellNav | null = null;

function storageKey(userId: string): string {
  return `${KEY_PREFIX}${userId.trim()}`;
}

function isNavTabId(v: unknown): v is NavTabId {
  return typeof v === 'string' && (TABS as string[]).includes(v);
}

function isPersistablePhase(v: unknown): v is PersistableAppPhase {
  return typeof v === 'string' && (PERSISTABLE as string[]).includes(v);
}

function normalizeChatRoute(raw: unknown): ParsedChatRoute | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  const mode = r.mode;
  const targetId = typeof r.targetId === 'string' ? r.targetId.trim() : '';
  if (
    mode !== 'dm' &&
    mode !== 'circle' &&
    mode !== 'group' &&
    mode !== 'ai' &&
    mode !== 'privateCircle'
  ) {
    return null;
  }
  if (!targetId) return null;
  return { mode, targetId };
}

function normalizePersisted(raw: unknown, userId: string): PersistedShellNav | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (!isNavTabId(r.activeTab) || !isPersistablePhase(r.phase)) return null;
  const chatRoute = normalizeChatRoute(r.chatRoute);
  if (!chatRoute) return null;
  const threadMessageId =
    typeof r.threadMessageId === 'string' && r.threadMessageId.trim()
      ? r.threadMessageId.trim()
      : null;
  if (r.phase === 'chatThread' && !threadMessageId) return null;
  return {
    activeTab: r.activeTab,
    phase: r.phase,
    chatRoute,
    threadMessageId,
    savedAt: Number(r.savedAt) || Date.now(),
  };
}

export function readAppShellNavigationMemory(userId: string): PersistedShellNav | null {
  const uid = userId.trim();
  if (!uid) return null;
  return memoryByUser.get(uid) ?? null;
}

export function getShellNavBootSnapshot(): PersistedShellNav | null {
  return bootSnapshot;
}

export function clearShellNavBootSnapshot(): void {
  bootSnapshot = null;
}

/** Load disk → memory; returns snapshot for boot routing (native only). */
export async function prepareShellNavForBoot(userId: string): Promise<PersistedShellNav | null> {
  const uid = userId.trim();
  if (!uid) {
    bootSnapshot = null;
    return null;
  }
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid));
    if (!raw) {
      bootSnapshot = null;
      return null;
    }
    const nav = normalizePersisted(JSON.parse(raw), uid);
    if (nav) {
      memoryByUser.set(uid, nav);
      bootSnapshot = nav;
      return nav;
    }
  } catch {
    /* ignore */
  }
  bootSnapshot = null;
  return null;
}

export function writeAppShellNavigationMemory(userId: string, nav: PersistedShellNav): void {
  const uid = userId.trim();
  if (!uid) return;
  memoryByUser.set(uid, nav);
  void AsyncStorage.setItem(storageKey(uid), JSON.stringify(nav)).catch(() => {});
}

export async function clearAppShellNavigation(userId: string | null | undefined): Promise<void> {
  const uid = String(userId || '').trim();
  if (!uid) return;
  memoryByUser.delete(uid);
  bootSnapshot = null;
  try {
    await AsyncStorage.removeItem(storageKey(uid));
  } catch {
    /* ignore */
  }
}

export function isPersistableShellPhase(phase: string): phase is PersistableAppPhase {
  return isPersistablePhase(phase);
}
