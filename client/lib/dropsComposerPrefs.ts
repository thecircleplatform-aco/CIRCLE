import AsyncStorage from '@react-native-async-storage/async-storage';

const LAST_CIRCLE_KEY = 'circle:drops:last-compose-circle';

export async function loadLastDropCircleId(userId: string): Promise<string | null> {
  try {
    const raw = await AsyncStorage.getItem(`${LAST_CIRCLE_KEY}:${userId}`);
    const id = raw?.trim();
    return id || null;
  } catch {
    return null;
  }
}

export async function saveLastDropCircleId(userId: string, circleId: string): Promise<void> {
  const id = circleId.trim();
  if (!id) return;
  try {
    await AsyncStorage.setItem(`${LAST_CIRCLE_KEY}:${userId}`, id);
  } catch {
    /* ignore */
  }
}
