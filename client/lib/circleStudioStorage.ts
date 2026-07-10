import AsyncStorage from '@react-native-async-storage/async-storage';

import type { CircleStudioTurn } from './circleStudioBot';
import {
  isLegacyStudioWelcomeTurn,
  migrateStudioTurns,
  needsWelcomeContentRefresh,
  seedStudioWelcomeTurn,
} from './circleStudioBot';

const KEY = (userId: string) => `circle_studio_chat_${userId}`;
const MAX_TURNS = 120;

function safeParse(raw: string | null): CircleStudioTurn[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is CircleStudioTurn =>
        Boolean(
          x &&
            typeof x === 'object' &&
            typeof (x as CircleStudioTurn).id === 'string' &&
            typeof (x as CircleStudioTurn).text === 'string' &&
            ((x as CircleStudioTurn).role === 'user' || (x as CircleStudioTurn).role === 'assistant')
        )
    );
  } catch {
    return [];
  }
}

export async function loadCircleStudioHistory(userId: string): Promise<CircleStudioTurn[]> {
  try {
    const rows = safeParse(await AsyncStorage.getItem(KEY(userId)));
    if (rows.some((row) => isLegacyStudioWelcomeTurn(row) || needsWelcomeContentRefresh(row))) {
      const migrated = migrateStudioTurns(rows);
      void saveCircleStudioHistory(userId, migrated);
      return migrated.slice(-MAX_TURNS);
    }
    if (rows.length) return rows.slice(-MAX_TURNS);
    return [seedStudioWelcomeTurn()];
  } catch {
    return [seedStudioWelcomeTurn()];
  }
}

export async function saveCircleStudioHistory(userId: string, turns: CircleStudioTurn[]): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY(userId), JSON.stringify(turns.slice(-MAX_TURNS)));
  } catch {
    /* optional */
  }
}
