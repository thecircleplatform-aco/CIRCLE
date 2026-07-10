import AsyncStorage from '@react-native-async-storage/async-storage';

import type { CircleCatalogKind } from './circleCatalogApi';

export const MINI_CIRCLE_ROWS_STORAGE_PREFIX = 'circle:mini-circle-rows:v1:';

export type MiniCircleRowCacheEntry = {
  kind: CircleCatalogKind;
  title: string;
  subtitle: string;
  timestampLabel?: string;
  lastActivityAt: number;
  bannerUrl?: string | null;
  iconUrl?: string | null;
};

export type MiniCircleRowsSnapshot = {
  rows: MiniCircleRowCacheEntry[];
  apiBase?: string;
  savedAt: number;
};

const byUser = new Map<string, MiniCircleRowsSnapshot>();

function storageKey(userId: string): string {
  return `${MINI_CIRCLE_ROWS_STORAGE_PREFIX}${userId.trim()}`;
}

function normalizeSnapshot(parsed: Partial<MiniCircleRowsSnapshot>): MiniCircleRowsSnapshot {
  return {
    rows: Array.isArray(parsed.rows) ? parsed.rows : [],
    apiBase: parsed.apiBase,
    savedAt: Number(parsed.savedAt) || 0,
  };
}

export function readMiniCircleRowsMemoryCache(
  userId: string,
  expectedApiBase?: string
): MiniCircleRowsSnapshot | null {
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

export async function loadMiniCircleRowsSnapshot(
  userId: string,
  expectedApiBase?: string
): Promise<MiniCircleRowsSnapshot | null> {
  const mem = readMiniCircleRowsMemoryCache(userId, expectedApiBase);
  if (mem) return mem;

  const uid = userId.trim();
  if (!uid) return null;
  try {
    const raw = await AsyncStorage.getItem(storageKey(uid));
    if (!raw) return null;
    const snapshot = normalizeSnapshot(JSON.parse(raw) as Partial<MiniCircleRowsSnapshot>);
    if (expectedApiBase && snapshot.apiBase && snapshot.apiBase !== expectedApiBase) {
      return null;
    }
    byUser.set(uid, snapshot);
    return snapshot;
  } catch {
    return null;
  }
}

export async function saveMiniCircleRowsSnapshot(
  userId: string,
  rows: MiniCircleRowCacheEntry[],
  apiBase: string
): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  const payload: MiniCircleRowsSnapshot = { rows, apiBase, savedAt: Date.now() };
  byUser.set(uid, payload);
  try {
    await AsyncStorage.setItem(storageKey(uid), JSON.stringify(payload));
  } catch {
    /* quota / private mode */
  }
}
