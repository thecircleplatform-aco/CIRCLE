import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image as ExpoImage } from 'expo-image';
import { sessionHeaders } from './circleSession';
import { circleApiBaseUrl } from './circleApiEnv';

export type SentMediaItem = {
  messageId: string;
  chatId: string;
  mediaUrl: string;
  thumbnailUrl?: string | null;
  width?: number | null;
  height?: number | null;
  sentAt: number;
  kind: 'image' | 'video';
};

const LOCAL_CACHE_KEYS = ['circle_chat_list_prefs_v1'];

export async function clearAppCacheData(): Promise<void> {
  await Promise.allSettled([
    ExpoImage.clearMemoryCache(),
    ExpoImage.clearDiskCache(),
    AsyncStorage.multiRemove(LOCAL_CACHE_KEYS),
  ]);
}

export async function fetchSentMedia(userId: string, kind: 'image' | 'video' = 'image'): Promise<SentMediaItem[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/storage/media?kind=${encodeURIComponent(kind)}&limit=100`, {
    headers: sessionHeaders(userId),
  });
  if (!res.ok) {
    throw new Error(`storage HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; items?: SentMediaItem[] };
  return Array.isArray(data.items) ? data.items : [];
}

export async function permanentlyDeleteSentMedia(userId: string, messageId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/storage/media/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    headers: sessionHeaders(userId),
  });
  if (!res.ok) {
    throw new Error(`delete media HTTP ${res.status}`);
  }
}
