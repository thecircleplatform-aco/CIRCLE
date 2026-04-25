import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import * as FileSystem from 'expo-file-system/legacy';
import * as ImageManipulator from 'expo-image-manipulator';
import { Image, Platform } from 'react-native';

const STORAGE_KEY = 'circle.customStickerPacks.v1';
/** Pack name for stickers saved from chat (full-screen viewer). */
export const SAVED_FROM_CHAT_PACK_NAME = 'Saved from chat';

/** `vault` = only you in the workshop until you publish; `in_strip` = listed in chat sticker picker; `shared_pending` = you opted in to future circle sharing. */
export type StickerSharing = 'vault' | 'in_strip' | 'shared_pending';

export type CustomStickerItem = {
  id: string;
  /** Relative to `FileSystem.documentDirectory` + `stickers/`, or full uri on web fallback */
  storageKey: string;
  width: number;
  height: number;
  displayName: string;
  sharing: StickerSharing;
  /** Original chat media URL when this sticker was saved from a message (for Remove / dedupe). */
  sourceUrl?: string;
};

export type CustomStickerPack = {
  id: string;
  name: string;
  stickers: CustomStickerItem[];
  updatedAt: number;
};

function stickersRoot(): string | null {
  const base = FileSystem.documentDirectory;
  if (!base) return null;
  return `${base}stickers/`;
}

export function resolveStickerUri(item: CustomStickerItem): string {
  const root = stickersRoot();
  if (root && !item.storageKey.startsWith('file:') && !item.storageKey.startsWith('blob:')) {
    return `${root}${item.storageKey}`;
  }
  return item.storageKey;
}

function normalizeSticker(raw: unknown): CustomStickerItem | null {
  if (!raw || typeof raw !== 'object') return null;
  const s = raw as Record<string, unknown>;
  if (typeof s.id !== 'string' || typeof s.storageKey !== 'string') return null;
  const w = typeof s.width === 'number' ? s.width : 0;
  const h = typeof s.height === 'number' ? s.height : 0;
  const name =
    typeof s.displayName === 'string' && s.displayName.trim().length > 0
      ? s.displayName.trim().slice(0, 48)
      : 'Sticker';
  let sharing: StickerSharing = 'in_strip';
  if (s.sharing === 'vault' || s.sharing === 'in_strip' || s.sharing === 'shared_pending') {
    sharing = s.sharing;
  }
  const sourceUrl =
    typeof s.sourceUrl === 'string' && s.sourceUrl.trim().length > 0
      ? stickerSourceKey(s.sourceUrl.trim())
      : undefined;
  return {
    id: s.id,
    storageKey: s.storageKey,
    width: w,
    height: h,
    displayName: name,
    sharing,
    ...(sourceUrl ? { sourceUrl } : {}),
  };
}

export async function loadCustomStickerPacks(): Promise<CustomStickerPack[]> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as CustomStickerPack[];
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter((p) => p && typeof p.id === 'string' && Array.isArray(p.stickers))
      .map((p) => ({
        ...p,
        stickers: (p.stickers as unknown[]).map(normalizeSticker).filter(Boolean) as CustomStickerItem[],
      }));
  } catch {
    return [];
  }
}

export async function saveCustomStickerPacks(packs: CustomStickerPack[]): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(packs));
}

export async function createCustomStickerPack(name: string): Promise<CustomStickerPack> {
  const packs = await loadCustomStickerPacks();
  const pack: CustomStickerPack = {
    id: Crypto.randomUUID(),
    name: name.trim().slice(0, 48) || 'My pack',
    stickers: [],
    updatedAt: Date.now(),
  };
  packs.push(pack);
  await saveCustomStickerPacks(packs);
  return pack;
}

export async function deleteCustomStickerPack(packId: string): Promise<void> {
  const packs = await loadCustomStickerPacks();
  const pack = packs.find((p) => p.id === packId);
  if (pack) {
    for (const s of pack.stickers) {
      try {
        const u = resolveStickerUri(s);
        if (u.startsWith('file:')) await FileSystem.deleteAsync(u, { idempotent: true });
      } catch {
        /* ignore */
      }
    }
    const root = stickersRoot();
    if (root) {
      try {
        await FileSystem.deleteAsync(`${root}${packId}`, { idempotent: true });
      } catch {
        /* ignore */
      }
    }
  }
  await saveCustomStickerPacks(packs.filter((p) => p.id !== packId));
}

export async function publishStickerToChatStrip(packId: string, stickerId: string): Promise<void> {
  const packs = await loadCustomStickerPacks();
  const pack = packs.find((p) => p.id === packId);
  if (!pack) return;
  const sticker = pack.stickers.find((s) => s.id === stickerId);
  if (!sticker) return;
  sticker.sharing = 'in_strip';
  pack.updatedAt = Date.now();
  await saveCustomStickerPacks(packs);
}

export async function markStickerSharedPending(packId: string, stickerId: string): Promise<void> {
  const packs = await loadCustomStickerPacks();
  const pack = packs.find((p) => p.id === packId);
  if (!pack) return;
  const sticker = pack.stickers.find((s) => s.id === stickerId);
  if (!sticker) return;
  sticker.sharing = 'shared_pending';
  pack.updatedAt = Date.now();
  await saveCustomStickerPacks(packs);
}

export async function deleteStickerFromPack(packId: string, stickerId: string): Promise<void> {
  const packs = await loadCustomStickerPacks();
  const pack = packs.find((p) => p.id === packId);
  if (!pack) return;
  const sticker = pack.stickers.find((s) => s.id === stickerId);
  if (sticker) {
    try {
      const u = resolveStickerUri(sticker);
      if (u.startsWith('file:')) await FileSystem.deleteAsync(u, { idempotent: true });
    } catch {
      /* ignore */
    }
  }
  pack.stickers = pack.stickers.filter((s) => s.id !== stickerId);
  pack.updatedAt = Date.now();
  await saveCustomStickerPacks(packs);
}

export type AppendStickerMeta = {
  displayName: string;
  sharing: StickerSharing;
  sourceUrl?: string;
};

/** Normalize URL for matching (strip query). */
export function stickerSourceKey(url: string): string {
  const t = String(url || '').trim();
  if (!t) return '';
  const i = t.indexOf('?');
  return (i >= 0 ? t.slice(0, i) : t).trim();
}

export function findStickerBySourceUrl(
  packs: CustomStickerPack[],
  remoteUri: string
): { packId: string; sticker: CustomStickerItem } | null {
  const key = stickerSourceKey(remoteUri);
  if (!key) return null;
  for (const p of packs) {
    for (const s of p.stickers) {
      if (s.sourceUrl && stickerSourceKey(s.sourceUrl) === key) {
        return { packId: p.id, sticker: s };
      }
    }
  }
  return null;
}

export async function ensureSavedFromChatPack(): Promise<string> {
  const packs = await loadCustomStickerPacks();
  const hit = packs.find((p) => p.name === SAVED_FROM_CHAT_PACK_NAME);
  if (hit) return hit.id;
  const created = await createCustomStickerPack(SAVED_FROM_CHAT_PACK_NAME);
  return created.id;
}

/**
 * Square-crop + resize a remote chat image into the "Saved from chat" pack (`in_strip`).
 * Returns `duplicate` if this URL was already saved.
 */
export async function importStickerFromChatImage(
  remoteUri: string,
  displayName: string
): Promise<'added' | 'duplicate'> {
  const packs = await loadCustomStickerPacks();
  if (findStickerBySourceUrl(packs, remoteUri)) return 'duplicate';

  const { w, h } = await new Promise<{ w: number; h: number }>((resolve, reject) => {
    Image.getSize(
      remoteUri,
      (width, height) => resolve({ w: width, h: height }),
      (e) => reject(e)
    );
  }).catch(() => ({ w: 512, h: 512 }));

  const cw = Math.max(1, w);
  const ch = Math.max(1, h);
  const side = Math.min(cw, ch);
  const ox = Math.floor((cw - side) / 2);
  const oy = Math.floor((ch - side) / 2);

  const manip = await ImageManipulator.manipulateAsync(
    remoteUri,
    [
      { crop: { originX: ox, originY: oy, width: side, height: side } },
      { resize: { width: 512, height: 512 } },
    ],
    { compress: 0.88, format: ImageManipulator.SaveFormat.JPEG }
  );

  const packId = await ensureSavedFromChatPack();
  await appendStickerFileToPack(packId, manip.uri, manip.width, manip.height, {
    displayName: displayName.trim().slice(0, 48) || 'From chat',
    sharing: 'in_strip',
    sourceUrl: remoteUri,
  });
  return 'added';
}

export async function removeStickerBySourceUrl(remoteUri: string): Promise<boolean> {
  const packs = await loadCustomStickerPacks();
  const hit = findStickerBySourceUrl(packs, remoteUri);
  if (!hit) return false;
  await deleteStickerFromPack(hit.packId, hit.sticker.id);
  return true;
}

/**
 * Persists a processed square image (e.g. from `expo-image-manipulator`) into the pack folder.
 */
export async function appendStickerFileToPack(
  packId: string,
  processedImageUri: string,
  width: number,
  height: number,
  meta?: AppendStickerMeta
): Promise<CustomStickerItem> {
  const packs = await loadCustomStickerPacks();
  const pack = packs.find((p) => p.id === packId);
  if (!pack) throw new Error('Pack not found');

  const id = Crypto.randomUUID();
  const root = stickersRoot();

  let storageKey: string;
  if (root && Platform.OS !== 'web') {
    const dir = `${root}${packId}`;
    await FileSystem.makeDirectoryAsync(dir, { intermediates: true });
    const dest = `${dir}/${id}.jpg`;
    await FileSystem.copyAsync({ from: processedImageUri, to: dest });
    storageKey = `${packId}/${id}.jpg`;
  } else {
    // Web or no document dir: keep manipulator uri (session-local)
    storageKey = processedImageUri;
  }

  const displayName =
    meta?.displayName?.trim().slice(0, 48) && meta.displayName.trim().length > 0
      ? meta.displayName.trim().slice(0, 48)
      : 'Sticker';
  const sharing: StickerSharing =
    meta?.sharing === 'vault' || meta?.sharing === 'in_strip' || meta?.sharing === 'shared_pending'
      ? meta.sharing
      : 'vault';

  const item: CustomStickerItem = {
    id,
    storageKey,
    width,
    height,
    displayName,
    sharing,
    ...(meta?.sourceUrl ? { sourceUrl: stickerSourceKey(meta.sourceUrl) } : {}),
  };
  pack.stickers.push(item);
  pack.updatedAt = Date.now();
  await saveCustomStickerPacks(packs);
  return item;
}
