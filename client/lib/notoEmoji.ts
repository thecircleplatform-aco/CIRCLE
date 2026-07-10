import { Platform } from 'react-native';

/** Font stack for consistent Noto-style emoji previews (web loads Noto Color Emoji). */
export const NOTO_EMOJI_FONT_FAMILY = Platform.select({
  web: "'Noto Color Emoji', 'Apple Color Emoji', 'Segoe UI Emoji', sans-serif",
  ios: 'System',
  android: 'Noto Color Emoji',
  default: 'System',
});

/** Convert emoji grapheme to Noto Emoji CDN slug (e.g. 😀 → 1f600, ❤️ → 2764_fe0f). */
export function emojiToNotoSlug(emoji: string): string {
  const chars = [...emoji.normalize('NFC')];
  const parts: string[] = [];
  for (const ch of chars) {
    const cp = ch.codePointAt(0);
    if (cp == null) continue;
    if (cp === 0xfe0f) continue;
    parts.push(cp.toString(16).toLowerCase());
  }
  return parts.join('_') || '1f600';
}

export type NotoPreviewKind = 'png' | 'gif';

export type NotoAssetSize = 128 | 512;

/** Google Noto Emoji static/animated preview URL for sticker grid cells. */
export function notoEmojiPreviewUrl(
  emoji: string,
  kind: NotoPreviewKind = 'png',
  size: NotoAssetSize = 512
): string {
  const slug = emojiToNotoSlug(emoji);
  const ext = kind === 'gif' ? 'gif' : 'png';
  const assetSize = kind === 'gif' ? 512 : size;
  return `https://fonts.gstatic.com/s/e/notoemoji/latest/${slug}/${assetSize}.${ext}`;
}

/** Picker grid GIF URL (Noto only ships animated assets at 512). */
export function notoEmojiPickerGifUrl(emoji: string): string {
  return notoEmojiPreviewUrl(emoji, 'gif', 512);
}

/** Warm a batch of PNGs into disk cache; resolves when done. */
export function warmNotoEmojiPngs(emojis: readonly string[]): Promise<void> {
  if (emojis.length === 0) return Promise.resolve();
  return import('expo-image')
    .then(({ Image }) =>
      Promise.all(
        emojis.map((ch) =>
          Image.prefetch(notoEmojiPreviewUrl(ch, 'png', 128), 'memory-disk').catch(() => false)
        )
      )
    )
    .then(() => {})
    .catch(() => {});
}

/** Prefetch Noto PNG (128) for instant picker appearance. */
export function prefetchNotoEmojiPngs(emojis: readonly string[], limit = 90): void {
  const batch = emojis.slice(0, limit);
  if (batch.length === 0) return;
  try {
    void import('expo-image').then(({ Image }) => {
      for (const ch of batch) {
        void Image.prefetch(notoEmojiPreviewUrl(ch, 'png', 128), 'memory-disk');
      }
    });
  } catch {
    /* ignore prefetch failures */
  }
}

/** Prefetch picker GIF (128) — small decode for keyboard grid. */
export function prefetchNotoEmojiGifs(emojis: readonly string[], limit = 32): void {
  const batch = emojis.slice(0, limit);
  if (batch.length === 0) return;
  try {
    void import('expo-image').then(({ Image }) => {
      for (const ch of batch) {
        void Image.prefetch(notoEmojiPickerGifUrl(ch), 'memory-disk');
      }
    });
  } catch {
    /* ignore */
  }
}

/** Prefetch Noto PNG (128) + GIF (512) for chat bubbles / reactions. */
export function prefetchNotoEmojiAnimated(emojis: readonly string[], limit = 90): void {
  const batch = emojis.slice(0, limit);
  if (batch.length === 0) return;
  try {
    void import('expo-image').then(({ Image }) => {
      for (const ch of batch) {
        void Image.prefetch(notoEmojiPreviewUrl(ch, 'png', 128), 'memory-disk');
        void Image.prefetch(notoEmojiPreviewUrl(ch, 'gif', 512), 'memory-disk');
      }
    });
  } catch {
    /* ignore prefetch failures */
  }
}

/** Warm the full catalog PNGs in batches (call when emoji panel opens). */
export function prefetchNotoEmojiCatalogPngs(emojis: readonly string[], batchSize = 160): void {
  if (emojis.length === 0) return;
  let i = 0;
  const runBatch = () => {
    const slice = emojis.slice(i, i + batchSize);
    if (slice.length === 0) return;
    prefetchNotoEmojiPngs(slice, slice.length);
    i += batchSize;
    if (i < emojis.length) {
      setTimeout(runBatch, 60);
    }
  };
  runBatch();
}

/** Warm full-catalog picker GIFs (128) into expo-image disk cache. */
export function warmNotoEmojiCatalogGifs(
  emojis: readonly string[],
  batchSize = 48
): Promise<void> {
  if (emojis.length === 0) return Promise.resolve();
  return new Promise((resolve) => {
    let i = 0;
    const runBatch = () => {
      const slice = emojis.slice(i, i + batchSize);
      if (slice.length === 0) {
        resolve();
        return;
      }
      void import('expo-image')
        .then(({ Image }) =>
          Promise.all(
            slice.map((ch) =>
              Image.prefetch(notoEmojiPickerGifUrl(ch), 'memory-disk').catch(() => false)
            )
          )
        )
        .catch(() => {})
        .finally(() => {
          i += batchSize;
          if (i < emojis.length) {
            setTimeout(runBatch, 80);
          } else {
            resolve();
          }
        });
    };
    setTimeout(runBatch, 200);
  });
}

/** Fire-and-forget catalog GIF warm (picker / chat opportunistic prefetch). */
export function prefetchNotoEmojiCatalogGifs(emojis: readonly string[], batchSize = 36): void {
  void warmNotoEmojiCatalogGifs(emojis, batchSize);
}
