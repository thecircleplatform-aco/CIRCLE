import AsyncStorage from '@react-native-async-storage/async-storage';

const PREFIX = 'circle:hidden-messages:v1:';

/** User can undo "delete for me" within this window. */
export const DELETE_FOR_ME_RECOVER_MS = 3000;

function key(userId: string, chatId: string): string {
  return `${PREFIX}${userId.trim()}:${chatId.trim()}`;
}

export async function loadHiddenMessageIds(userId: string, chatId: string): Promise<Set<string>> {
  try {
    const raw = await AsyncStorage.getItem(key(userId, chatId));
    if (!raw) return new Set();
    const arr = JSON.parse(raw) as string[];
    return new Set(Array.isArray(arr) ? arr : []);
  } catch {
    return new Set();
  }
}

async function persistHiddenMessageIds(
  userId: string,
  chatId: string,
  ids: Set<string>
): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId, chatId), JSON.stringify([...ids]));
  } catch {
    /* ignore */
  }
}

export async function hideMessageForMe(
  userId: string,
  chatId: string,
  messageId: string,
  existing: Set<string>
): Promise<Set<string>> {
  const next = new Set(existing);
  next.add(messageId.trim());
  await persistHiddenMessageIds(userId, chatId, next);
  return next;
}

export async function unhideMessageForMe(
  userId: string,
  chatId: string,
  messageId: string,
  existing: Set<string>
): Promise<Set<string>> {
  const next = new Set(existing);
  next.delete(messageId.trim());
  await persistHiddenMessageIds(userId, chatId, next);
  return next;
}
