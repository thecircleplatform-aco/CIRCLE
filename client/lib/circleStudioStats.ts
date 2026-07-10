import AsyncStorage from '@react-native-async-storage/async-storage';

import { STUDIO_CIRCLE_LIMIT, STUDIO_MINI_CIRCLE_LIMIT } from './circleStudioConstants';

export type CircleStudioStatsSnapshot = {
  circlesBuilt: number;
  circlesLimit: number;
  circlesPublished: number;
  miniCirclesBuilt: number;
  miniCirclesLimit: number;
  miniCirclesLive: number;
};

const KEY = (userId: string) => `circle_studio_stats_${userId}`;

const DEFAULT_STATS: Omit<CircleStudioStatsSnapshot, 'circlesLimit' | 'miniCirclesLimit'> = {
  circlesBuilt: 0,
  circlesPublished: 0,
  miniCirclesBuilt: 0,
  miniCirclesLive: 0,
};

export function defaultStudioStats(): CircleStudioStatsSnapshot {
  return {
    ...DEFAULT_STATS,
    circlesLimit: STUDIO_CIRCLE_LIMIT,
    miniCirclesLimit: STUDIO_MINI_CIRCLE_LIMIT,
  };
}

export async function loadStudioStats(userId: string): Promise<CircleStudioStatsSnapshot> {
  try {
    const raw = await AsyncStorage.getItem(KEY(userId));
    if (!raw) return defaultStudioStats();
    const parsed = JSON.parse(raw) as Partial<CircleStudioStatsSnapshot>;
    return {
      circlesBuilt: Number(parsed.circlesBuilt) || 0,
      circlesLimit: STUDIO_CIRCLE_LIMIT,
      circlesPublished: Number(parsed.circlesPublished) || 0,
      miniCirclesBuilt: Number(parsed.miniCirclesBuilt) || 0,
      miniCirclesLimit: STUDIO_MINI_CIRCLE_LIMIT,
      miniCirclesLive: Number(parsed.miniCirclesLive) || 0,
    };
  } catch {
    return defaultStudioStats();
  }
}

export async function saveStudioStats(
  userId: string,
  patch: Partial<CircleStudioStatsSnapshot>
): Promise<CircleStudioStatsSnapshot> {
  const current = await loadStudioStats(userId);
  const next = { ...current, ...patch };
  try {
    await AsyncStorage.setItem(KEY(userId), JSON.stringify(next));
  } catch {
    /* optional */
  }
  return next;
}
