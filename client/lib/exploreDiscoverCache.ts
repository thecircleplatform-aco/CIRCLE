import AsyncStorage from '@react-native-async-storage/async-storage';
import { circleApiBaseUrl } from './circleApiEnv';
import type { DiscoverCircle, DiscoverableDmUser } from './circleSpacesApi';
import { discoverCirclesApi, discoverUsersForDmApi } from './circleSpacesApi';

const TTL_MS = 10 * 60 * 1000;
export const EXPLORE_DISCOVER_STORAGE_PREFIX = 'circle:explore-discover:v1:';

export type ExploreDiscoverSnapshot = {
  users: DiscoverableDmUser[];
  circles: DiscoverCircle[];
  circlesCatalog: DiscoverCircle[];
  apiBase?: string;
  updatedAt: number;
};

const byUser = new Map<string, ExploreDiscoverSnapshot>();

function diskKey(userId: string): string {
  return `${EXPLORE_DISCOVER_STORAGE_PREFIX}${userId.trim()}`;
}

export function readExploreDiscoverCache(
  userId: string,
  opts?: { allowStale?: boolean }
): ExploreDiscoverSnapshot | null {
  const hit = byUser.get(userId);
  if (!hit) return null;
  const apiBase = circleApiBaseUrl();
  if (hit.apiBase && hit.apiBase !== apiBase) {
    byUser.delete(userId);
    return null;
  }
  if (!opts?.allowStale && Date.now() - hit.updatedAt > TTL_MS) {
    byUser.delete(userId);
    return null;
  }
  return hit;
}

export function writeExploreDiscoverCache(
  userId: string,
  patch: Partial<Pick<ExploreDiscoverSnapshot, 'users' | 'circles' | 'circlesCatalog'>>
): void {
  const prev = byUser.get(userId);
  const next: ExploreDiscoverSnapshot = {
    users: patch.users ?? prev?.users ?? [],
    circles: patch.circles ?? prev?.circles ?? [],
    circlesCatalog: patch.circlesCatalog ?? prev?.circlesCatalog ?? [],
    apiBase: circleApiBaseUrl(),
    updatedAt: Date.now(),
  };
  byUser.set(userId, next);
  void persistExploreDiscoverCache(userId, next);
}

async function persistExploreDiscoverCache(userId: string, snapshot: ExploreDiscoverSnapshot): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  try {
    await AsyncStorage.setItem(diskKey(uid), JSON.stringify(snapshot));
  } catch {
    /* ignore */
  }
}

/** Load saved people/circles from disk into the in-memory cache (survives app restart). */
export async function hydrateExploreDiscoverCache(userId: string): Promise<void> {
  const uid = userId.trim();
  if (!uid) return;
  const apiBase = circleApiBaseUrl();
  try {
    const raw = await AsyncStorage.getItem(diskKey(uid));
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<ExploreDiscoverSnapshot>;
    if (parsed.apiBase && parsed.apiBase !== apiBase) return;
    const diskSnap: ExploreDiscoverSnapshot = {
      users: Array.isArray(parsed.users) ? parsed.users : [],
      circles: Array.isArray(parsed.circles) ? parsed.circles : [],
      circlesCatalog: Array.isArray(parsed.circlesCatalog) ? parsed.circlesCatalog : [],
      apiBase: parsed.apiBase ?? apiBase,
      updatedAt: Number(parsed.updatedAt) || 0,
    };
    const mem = byUser.get(uid);
    if (!mem || diskSnap.updatedAt >= mem.updatedAt) {
      byUser.set(uid, diskSnap);
    }
  } catch {
    /* ignore corrupt cache */
  }
}

/** Background prefetch so Explore / Circles segment can hydrate instantly. */
export function warmExploreDiscoverCache(userId: string): void {
  const uid = userId.trim();
  if (!uid) return;

  void hydrateExploreDiscoverCache(uid).then(() => {
    const fresh = readExploreDiscoverCache(uid);
    if (fresh && fresh.circlesCatalog.length > 0 && fresh.users.length > 0) return;

    void Promise.all([
      discoverCirclesApi(uid, { limit: 100 }),
      discoverUsersForDmApi(uid, { limit: 60 }),
    ])
      .then(([circles, users]) => {
        writeExploreDiscoverCache(uid, {
          circles,
          circlesCatalog: circles,
          users,
        });
      })
      .catch(() => {});
  });
}
