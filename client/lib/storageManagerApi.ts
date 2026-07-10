import AsyncStorage from '@react-native-async-storage/async-storage';
import { Image as ExpoImage } from 'expo-image';
import { circleApiBaseUrl, resolveAbsoluteCircleMediaUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';

export type SentMediaItem = {
  messageId: string;
  chatId: string;
  mediaUrl: string;
  thumbnailUrl?: string | null;
  width?: number | null;
  height?: number | null;
  sentAt: number;
  kind: 'image' | 'video' | 'voice' | 'sticker';
};

const LOCAL_CACHE_KEYS = ['circle_chat_list_prefs_v1', 'circle_chat_list_prefs_v2'];

export async function clearAppCacheData(): Promise<void> {
  let searchKeys: string[] = [];
  try {
    const all = await AsyncStorage.getAllKeys();
    searchKeys = all.filter(
      (k) =>
        k.startsWith('circle:drops:search-history:') ||
        k.startsWith('circle:chats-list:v1:') ||
        k.startsWith('circle:chat-messages:v1:') ||
        k.startsWith('circle:explore-discover:v1:')
    );
  } catch {
    searchKeys = [];
  }
  const toRemove = [...new Set([...LOCAL_CACHE_KEYS, ...searchKeys])];
  await Promise.allSettled([
    ExpoImage.clearMemoryCache(),
    ExpoImage.clearDiskCache(),
    toRemove.length ? AsyncStorage.multiRemove(toRemove) : Promise.resolve(),
  ]);
}

export async function fetchSentMedia(
  userId: string,
  kind: 'image' | 'video' | 'voice' | 'sticker' = 'image'
): Promise<SentMediaItem[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/storage/media?kind=${encodeURIComponent(kind)}&limit=100`, {
    headers: sessionHeaders(userId),
  });
  if (!res.ok) {
    throw new Error(`storage HTTP ${res.status}`);
  }
  const data = (await res.json()) as { ok?: boolean; items?: SentMediaItem[] };
  const raw = Array.isArray(data.items) ? data.items : [];
  return raw.map((it) => {
    const mediaUrl = resolveAbsoluteCircleMediaUrl(it.mediaUrl) ?? String(it.mediaUrl || '').trim();
    const thumb =
      it.thumbnailUrl != null && String(it.thumbnailUrl).trim()
        ? resolveAbsoluteCircleMediaUrl(it.thumbnailUrl) ?? String(it.thumbnailUrl).trim()
        : null;
    return { ...it, mediaUrl, thumbnailUrl: thumb };
  });
}

export async function permanentlyDeleteSentMedia(userId: string, messageId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/storage/media/${encodeURIComponent(messageId)}`, {
    method: 'DELETE',
    headers: sessionHeaders(userId),
  });
  if (!res.ok) {
    let detail = '';
    try {
      const j = (await res.json()) as { error?: string };
      if (j && typeof j.error === 'string') detail = ` (${j.error})`;
    } catch {
      /* ignore */
    }
    throw new Error(`delete media HTTP ${res.status}${detail}`);
  }
}

export type BulkDeleteSentMediaResult = {
  deleted: string[];
  errors: Array<{ messageId: string; code: string }>;
};

async function deleteSentMediaOneByOne(
  userId: string,
  messageIds: string[]
): Promise<BulkDeleteSentMediaResult> {
  const deleted: string[] = [];
  const errors: Array<{ messageId: string; code: string }> = [];
  for (const messageId of messageIds) {
    try {
      await permanentlyDeleteSentMedia(userId, messageId);
      deleted.push(messageId);
    } catch (e) {
      const code = e instanceof Error ? e.message : String(e);
      errors.push({ messageId, code });
    }
  }
  return { deleted, errors };
}

/**
 * Deletes via `POST …/bulk-delete` when available. Falls back to per-message `DELETE …/media/:id`
 * (some deployed API builds or proxies only expose the single-delete route).
 */
export async function bulkPermanentlyDeleteSentMedia(
  userId: string,
  messageIds: string[]
): Promise<BulkDeleteSentMediaResult> {
  const ids = [...new Set(messageIds.map((x) => String(x || '').trim()).filter(Boolean))];
  if (!ids.length) {
    return { deleted: [], errors: [] };
  }

  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/storage/media/bulk-delete`, {
    method: 'POST',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify({ messageIds: ids }),
  });

  if (res.status === 404 || res.status === 405) {
    return deleteSentMediaOneByOne(userId, ids);
  }

  if (!res.ok) {
    let detail = '';
    try {
      const j = (await res.json()) as { error?: string };
      if (j && typeof j.error === 'string') detail = ` (${j.error})`;
    } catch {
      /* ignore */
    }
    throw new Error(`bulk delete media HTTP ${res.status}${detail}`);
  }

  let data: {
    deleted?: string[];
    errors?: Array<{ messageId: string; code: string }>;
  };
  try {
    data = (await res.json()) as typeof data;
  } catch {
    return deleteSentMediaOneByOne(userId, ids);
  }
  const deleted = Array.isArray(data.deleted) ? data.deleted.map((x) => String(x)) : [];
  const errors = Array.isArray(data.errors) ? data.errors : [];
  if (!deleted.length && !errors.length && ids.length) {
    return deleteSentMediaOneByOne(userId, ids);
  }
  return { deleted, errors };
}
