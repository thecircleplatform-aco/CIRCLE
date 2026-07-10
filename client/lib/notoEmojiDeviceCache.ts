import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

import { CHAT_EMOJI_CATALOG } from './chatEmojiCatalog';
import { CHAT_EMOJI_PACKS } from './chatEmojiPacks';
import { segmentDraftWithEmojis } from './emojiOnlyMessage';
import {
  notoEmojiPickerGifUrl,
  notoEmojiPreviewUrl,
  prefetchNotoEmojiAnimated,
  prefetchNotoEmojiCatalogPngs,
  prefetchNotoEmojiGifs,
  warmNotoEmojiCatalogGifs,
  warmNotoEmojiPngs,
} from './notoEmoji';
import { prefetchEmojisLottie } from './emojiCacheManager';

const CACHE_DONE_KEY = '@circle/notoEmojiCacheReady';
const CACHE_VERSION_KEY = '@circle/notoEmojiCacheVersion';
/** Bump when catalog or asset strategy changes to re-warm once. */
const CACHE_VERSION = '7-lottie-disk-cache';

let initStarted = false;

function prefetchUrlWeb(url: string): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  try {
    const link = document.createElement('link');
    link.rel = 'prefetch';
    link.as = 'image';
    link.href = url;
    document.head.appendChild(link);
  } catch {
    /* ignore */
  }
}

function dedupedCatalog(): string[] {
  return [...new Set(CHAT_EMOJI_CATALOG.map((e) => e.ch))];
}

/** Smileys + people packs first — what the picker shows on open. */
function priorityPickerEmojis(): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const pack of CHAT_EMOJI_PACKS.slice(0, 2)) {
    for (const ch of pack.emojis) {
      if (!seen.has(ch)) {
        seen.add(ch);
        out.push(ch);
      }
    }
  }
  return out;
}

/** Warm PNG + GIF for emojis found in chat message bodies. */
export function prefetchEmojisFromTexts(texts: readonly string[], limit = 120): void {
  const seen = new Set<string>();
  for (const text of texts) {
    for (const seg of segmentDraftWithEmojis(text)) {
      if (seg.kind === 'emoji') seen.add(seg.emoji);
      if (seen.size >= limit) break;
    }
    if (seen.size >= limit) break;
  }
  if (seen.size === 0) return;
  const batch = [...seen];
  prefetchNotoEmojiAnimated(batch, batch.length);
  if (Platform.OS === 'web') {
    for (const ch of batch) {
      prefetchUrlWeb(notoEmojiPreviewUrl(ch, 'png', 128));
      prefetchUrlWeb(notoEmojiPreviewUrl(ch, 'gif', 512));
    }
  }
}

function warmWebCatalogGifs(emojis: readonly string[]): Promise<void> {
  if (Platform.OS !== 'web' || emojis.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let i = 0;
    const batchSize = 64;
    const runBatch = () => {
      const slice = emojis.slice(i, i + batchSize);
      if (slice.length === 0) {
        resolve();
        return;
      }
      for (const ch of slice) {
        prefetchUrlWeb(notoEmojiPickerGifUrl(ch));
        prefetchUrlWeb(notoEmojiPreviewUrl(ch, 'png', 128));
      }
      i += batchSize;
      if (i < emojis.length) {
        setTimeout(runBatch, 60);
      } else {
        resolve();
      }
    };
    runBatch();
  });
}

/**
 * On app load: warm picker assets into on-device disk cache.
 * Priority packs first (instant keyboard), full catalog continues in background.
 */
export async function initNotoEmojiDeviceCache(): Promise<void> {
  if (initStarted) return;
  initStarted = true;
  try {
    const [done, version] = await Promise.all([
      AsyncStorage.getItem(CACHE_DONE_KEY),
      AsyncStorage.getItem(CACHE_VERSION_KEY),
    ]);
    const catalog = dedupedCatalog();
    if (done === '1' && version === CACHE_VERSION) {
      return;
    }

    const priority = priorityPickerEmojis();
    await warmNotoEmojiPngs(priority);
    prefetchNotoEmojiGifs(priority, priority.length);
    void prefetchEmojisLottie(priority, priority.length);

    prefetchNotoEmojiCatalogPngs(catalog);
    const finish = async () => {
      if (Platform.OS === 'web') {
        await warmWebCatalogGifs(catalog);
      } else {
        await warmNotoEmojiCatalogGifs(catalog);
      }
      await AsyncStorage.multiSet([
        [CACHE_DONE_KEY, '1'],
        [CACHE_VERSION_KEY, CACHE_VERSION],
      ]);
    };
    void finish();
  } catch {
    /* non-fatal */
  }
}
