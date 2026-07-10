import AsyncStorage from '@react-native-async-storage/async-storage';
import type { PrivateCircleSummary } from './community/types';
import type { DiscoverCircle, PrivateDmChat, UserGroupListItem } from './circleSpacesApi';

export const CHATS_LIST_STORAGE_PREFIX = 'circle:chats-list:v1:';

export type ChatsListSnapshot = {
  joinedCircles: DiscoverCircle[];
  userGroups: UserGroupListItem[];
  privateChats: PrivateDmChat[];
  privateCircles: PrivateCircleSummary[];
  /** API host the snapshot came from — ignore cache when backend changes. */
  apiBase?: string;
  savedAt: number;
};

function storageKey(userId: string): string {
  return `${CHATS_LIST_STORAGE_PREFIX}${userId.trim()}`;
}

const byUser = new Map<string, ChatsListSnapshot>();

function normalizeChatsListSnapshot(parsed: Partial<ChatsListSnapshot>): ChatsListSnapshot {
  return {
    joinedCircles: Array.isArray(parsed.joinedCircles) ? parsed.joinedCircles : [],
    userGroups: Array.isArray(parsed.userGroups) ? parsed.userGroups : [],
    privateChats: Array.isArray(parsed.privateChats) ? parsed.privateChats : [],
    privateCircles: Array.isArray(parsed.privateCircles) ? parsed.privateCircles : [],
    apiBase: parsed.apiBase,
    savedAt: Number(parsed.savedAt) || 0,
  };
}

export function chatsListSnapshotHasRows(snapshot: ChatsListSnapshot | null | undefined): boolean {
  if (!snapshot) return false;
  return (
    snapshot.joinedCircles.length > 0 ||
    snapshot.userGroups.length > 0 ||
    snapshot.privateChats.length > 0 ||
    snapshot.privateCircles.length > 0
  );
}

/** Instant read from in-memory cache (no AsyncStorage round-trip). */
export function readChatsListMemoryCache(
  userId: string,
  expectedApiBase?: string
): ChatsListSnapshot | null {
  const uid = userId.trim();
  if (!uid) return null;
  const hit = byUser.get(uid);
  if (!hit) return null;
  if (expectedApiBase && hit.apiBase && hit.apiBase !== expectedApiBase) {
    byUser.delete(uid);
    return null;
  }
  return hit;
}

export async function loadChatsListSnapshot(
  userId: string,
  expectedApiBase?: string
): Promise<ChatsListSnapshot | null> {
  const mem = readChatsListMemoryCache(userId, expectedApiBase);
  if (mem) return mem;

  const uid = userId.trim();
  if (!uid) return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const snapshot = normalizeChatsListSnapshot(JSON.parse(raw) as Partial<ChatsListSnapshot>);
    if (expectedApiBase && snapshot.apiBase && snapshot.apiBase !== expectedApiBase) {
      return null;
    }
    byUser.set(uid, snapshot);
    return snapshot;
  } catch {
    return null;
  }
}

export async function saveChatsListSnapshot(
  userId: string,
  snapshot: Omit<ChatsListSnapshot, 'savedAt' | 'apiBase'>,
  apiBase: string
): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  const payload: ChatsListSnapshot = { ...snapshot, apiBase, savedAt: Date.now() };
  byUser.set(uid, payload);
  try {
    await AsyncStorage.setItem(storageKey(uid), JSON.stringify(payload));
  } catch {
    /* quota / private mode */
  }
}

/** Load chats list from disk into memory (survives app restart). */
export async function hydrateChatsListMemoryCache(userId: string): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid));
    if (!raw) return;
    const diskSnap = normalizeChatsListSnapshot(JSON.parse(raw) as Partial<ChatsListSnapshot>);
    const mem = byUser.get(uid);
    if (!mem || diskSnap.savedAt >= mem.savedAt) {
      byUser.set(uid, diskSnap);
    }
  } catch {
    /* ignore corrupt cache */
  }
}
