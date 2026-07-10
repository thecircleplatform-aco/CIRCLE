import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Rivenn coach = private, on-device chat history between the logged-in user and
 * the Rivenn assistant. Nothing here is posted to a circle or synced to a
 * server; it lives only in local storage and the user can clear it.
 *
 * Two memory modes:
 *  - 'private': Rivenn only reasons about THIS chat (e.g. the current DM/circle).
 *  - 'global' : Rivenn reasons about the user's whole activity across all chats.
 *
 * History is bucketed so the two modes never bleed into each other, and each
 * account (userId) is isolated:
 *  - private → one thread per (userId, chatId)
 *  - global  → one thread per userId
 */

export type RivennMode = 'private' | 'global';

export type RivennTurnRole = 'user' | 'assistant';

export type RivennTurn = {
  id: string;
  role: RivennTurnRole;
  text: string;
  createdAt: number;
  /** Mode the turn was produced in (useful when both feed one view later). */
  mode: RivennMode;
};

const MODE_PREF_KEY = (userId: string) => `rivenn_mode_${userId}`;
const PRIVATE_KEY = (userId: string, chatId: string) => `rivenn_coach_${userId}_${chatId}`;
const GLOBAL_KEY = (userId: string) => `rivenn_coach_global_${userId}`;

/** Hard cap so device storage can't grow unbounded. */
const MAX_TURNS = 200;

function historyKey(userId: string, chatId: string, mode: RivennMode): string {
  return mode === 'global' ? GLOBAL_KEY(userId) : PRIVATE_KEY(userId, chatId);
}

export function makeRivennTurn(role: RivennTurnRole, text: string, mode: RivennMode): RivennTurn {
  return {
    id: `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`,
    role,
    text,
    createdAt: Date.now(),
    mode,
  };
}

function safeParseTurns(raw: string | null): RivennTurn[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (x): x is RivennTurn =>
        Boolean(
          x &&
            typeof x === 'object' &&
            typeof (x as RivennTurn).id === 'string' &&
            typeof (x as RivennTurn).text === 'string' &&
            ((x as RivennTurn).role === 'user' || (x as RivennTurn).role === 'assistant')
        )
    );
  } catch {
    return [];
  }
}

export async function loadRivennMode(userId: string): Promise<RivennMode> {
  try {
    const raw = await AsyncStorage.getItem(MODE_PREF_KEY(userId));
    return raw === 'global' ? 'global' : 'private';
  } catch {
    return 'private';
  }
}

export async function saveRivennMode(userId: string, mode: RivennMode): Promise<void> {
  try {
    await AsyncStorage.setItem(MODE_PREF_KEY(userId), mode);
  } catch {
    /* non-fatal */
  }
}

export async function loadRivennHistory(
  userId: string,
  chatId: string,
  mode: RivennMode
): Promise<RivennTurn[]> {
  if (!userId) return [];
  try {
    const raw = await AsyncStorage.getItem(historyKey(userId, chatId, mode));
    return safeParseTurns(raw);
  } catch {
    return [];
  }
}

export async function saveRivennHistory(
  userId: string,
  chatId: string,
  mode: RivennMode,
  turns: RivennTurn[]
): Promise<void> {
  if (!userId) return;
  const trimmed = turns.length > MAX_TURNS ? turns.slice(turns.length - MAX_TURNS) : turns;
  try {
    await AsyncStorage.setItem(historyKey(userId, chatId, mode), JSON.stringify(trimmed));
  } catch {
    /* non-fatal */
  }
}

export async function appendRivennTurns(
  userId: string,
  chatId: string,
  mode: RivennMode,
  newTurns: RivennTurn[]
): Promise<RivennTurn[]> {
  const prev = await loadRivennHistory(userId, chatId, mode);
  const next = [...prev, ...newTurns];
  await saveRivennHistory(userId, chatId, mode, next);
  return next.length > MAX_TURNS ? next.slice(next.length - MAX_TURNS) : next;
}

/** Clear the history for the active bucket only (this mode + chat). */
export async function clearRivennHistory(
  userId: string,
  chatId: string,
  mode: RivennMode
): Promise<void> {
  if (!userId) return;
  try {
    await AsyncStorage.removeItem(historyKey(userId, chatId, mode));
  } catch {
    /* non-fatal */
  }
}
