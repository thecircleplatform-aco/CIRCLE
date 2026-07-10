import {
  cacheDirectory,
  deleteAsync,
  downloadAsync,
  getInfoAsync,
  makeDirectoryAsync,
} from 'expo-file-system/legacy';

import { emojiToNotoSlug } from './notoEmoji';

const CACHE_DIR = `${cacheDirectory ?? ''}circle-emoji-lottie/`;
const CACHE_VERSION = 'v1';

let dirReady: Promise<void> | null = null;

export function lottieRemoteUrl(emoji: string): string {
  const slug = emojiToNotoSlug(emoji);
  return `https://fonts.gstatic.com/s/e/notoemoji/latest/${slug}/lottie.json`;
}

export function lottieCachePath(emoji: string): string {
  return `${CACHE_DIR}${emojiToNotoSlug(emoji)}.json`;
}

async function ensureCacheDir(): Promise<void> {
  if (!cacheDirectory) return;
  if (!dirReady) {
    dirReady = (async () => {
      const info = await getInfoAsync(CACHE_DIR);
      if (!info.exists) await makeDirectoryAsync(CACHE_DIR, { intermediates: true });
    })();
  }
  await dirReady;
}

/** Returns a file:// URI if the Lottie JSON is on disk, else null. */
export async function getCachedLottieUri(emoji: string): Promise<string | null> {
  await ensureCacheDir();
  const path = lottieCachePath(emoji);
  const info = await getInfoAsync(path);
  if (!info.exists) return null;
  return path.startsWith('file://') ? path : `file://${path}`;
}

/** Download once from Noto CDN → local disk; returns file:// URI. */
export async function downloadLottieToCache(emoji: string): Promise<string | null> {
  await ensureCacheDir();
  const path = lottieCachePath(emoji);
  const existing = await getCachedLottieUri(emoji);
  if (existing) return existing;
  try {
    const result = await downloadAsync(lottieRemoteUrl(emoji), path);
    if (result.status !== 200) {
      await deleteAsync(path, { idempotent: true });
      return null;
    }
    return result.uri;
  } catch {
    await deleteAsync(path, { idempotent: true });
    return null;
  }
}

const inflight = new Map<string, Promise<string | null>>();

export function prefetchEmojiLottie(emoji: string): Promise<string | null> {
  const key = emojiToNotoSlug(emoji);
  const pending = inflight.get(key);
  if (pending) return pending;
  const job = downloadLottieToCache(emoji).finally(() => inflight.delete(key));
  inflight.set(key, job);
  return job;
}

/** Warm a batch of emoji Lottie files into disk cache (picker / chat prefetch). */
export async function prefetchEmojisLottie(
  emojis: readonly string[],
  limit = 48
): Promise<void> {
  const seen = new Set<string>();
  const batch: string[] = [];
  for (const ch of emojis) {
    const slug = emojiToNotoSlug(ch);
    if (seen.has(slug)) continue;
    seen.add(slug);
    batch.push(ch);
    if (batch.length >= limit) break;
  }
  const chunk = 8;
  for (let i = 0; i < batch.length; i += chunk) {
    await Promise.all(batch.slice(i, i + chunk).map((ch) => prefetchEmojiLottie(ch)));
  }
}

export function emojiCacheVersion(): string {
  return CACHE_VERSION;
}
