import AsyncStorage from '@react-native-async-storage/async-storage';

import type { CircleCallPrefsApi, IncomingCallPolicy } from './dmP2pCallApi';
import { fetchCallPrefsApi, patchCallPrefsApi } from './dmP2pCallApi';

export type { IncomingCallPolicy };

const STORAGE_PREFIX = 'circle:call_prefs:v1:';

function key(userId: string) {
  return `${STORAGE_PREFIX}${userId}`;
}

export function defaultCallPrefs(): Omit<CircleCallPrefsApi, 'updatedAt'> & { updatedAt: number } {
  return {
    incomingPolicy: 'everyone',
    lowData: false,
    autoSpeaker: false,
    cameraDefaultOn: true,
    saveCallHistory: true,
    updatedAt: 0,
  };
}

function mergePrefs(raw: Partial<CircleCallPrefsApi> | null): CircleCallPrefsApi {
  const d = defaultCallPrefs();
  if (!raw) return d;
  const pol = raw.incomingPolicy;
  return {
    incomingPolicy:
      pol === 'nobody' || pol === 'circles_only' || pol === 'everyone' ? pol : d.incomingPolicy,
    lowData: typeof raw.lowData === 'boolean' ? raw.lowData : d.lowData,
    autoSpeaker: typeof raw.autoSpeaker === 'boolean' ? raw.autoSpeaker : d.autoSpeaker,
    cameraDefaultOn: typeof raw.cameraDefaultOn === 'boolean' ? raw.cameraDefaultOn : d.cameraDefaultOn,
    saveCallHistory: typeof raw.saveCallHistory === 'boolean' ? raw.saveCallHistory : d.saveCallHistory,
    updatedAt: typeof raw.updatedAt === 'number' ? raw.updatedAt : d.updatedAt,
  };
}

export async function loadLocalCallPrefs(userId: string): Promise<CircleCallPrefsApi> {
  try {
    const raw = await AsyncStorage.getItem(key(userId));
    if (!raw) return defaultCallPrefs();
    const j = JSON.parse(raw) as Partial<CircleCallPrefsApi>;
    return mergePrefs(j);
  } catch {
    return defaultCallPrefs();
  }
}

export async function saveLocalCallPrefs(userId: string, prefs: CircleCallPrefsApi): Promise<void> {
  try {
    await AsyncStorage.setItem(key(userId), JSON.stringify(prefs));
  } catch {
    /* */
  }
}

/** Load from API and mirror to AsyncStorage. */
export async function syncCallPrefsFromServer(userId: string): Promise<CircleCallPrefsApi> {
  const prefs = await fetchCallPrefsApi(userId);
  await saveLocalCallPrefs(userId, prefs);
  return prefs;
}

export async function updateCallPrefsOnServer(
  userId: string,
  patch: Partial<{
    incomingPolicy: IncomingCallPolicy;
    lowData: boolean;
    autoSpeaker: boolean;
    cameraDefaultOn: boolean;
    saveCallHistory: boolean;
  }>
): Promise<CircleCallPrefsApi> {
  const prefs = await patchCallPrefsApi(userId, patch);
  await saveLocalCallPrefs(userId, prefs);
  return prefs;
}
