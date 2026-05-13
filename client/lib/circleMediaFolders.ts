import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

const SUBDIRS = ['audio', 'video', 'images', 'stickers'] as const;

/** Remote / chat media kinds that map into `circle/` subfolders. */
export type SaveRemoteMediaKind = 'image' | 'video' | 'voice' | 'sticker';

export type CircleMediaSubdir = (typeof SUBDIRS)[number];

/** Maps chat media kind to folder under `circle/`. */
export function circleMediaSubdirForKind(kind: SaveRemoteMediaKind): CircleMediaSubdir {
  if (kind === 'video') return 'video';
  if (kind === 'voice') return 'audio';
  if (kind === 'sticker') return 'stickers';
  return 'images';
}

/**
 * App-private layout: `documentDirectory/circle/audio|video|images/`.
 * Safe to call repeatedly (`makeDirectoryAsync` with intermediates).
 */
export async function ensureNativeCircleMediaLayout(): Promise<string | null> {
  if (Platform.OS === 'web') return null;
  const base = FileSystem.documentDirectory;
  if (!base) return null;
  const root = base.endsWith('/') ? `${base}circle` : `${base}/circle`;
  for (const sub of SUBDIRS) {
    const path = `${root}/${sub}`;
    await FileSystem.makeDirectoryAsync(path, { intermediates: true });
  }
  return `${root}/`;
}
