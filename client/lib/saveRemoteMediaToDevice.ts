import * as FileSystem from 'expo-file-system/legacy';
import { Platform } from 'react-native';

import { circleMediaSubdirForKind, ensureNativeCircleMediaLayout, type SaveRemoteMediaKind } from './circleMediaFolders';
import { getWritableWebCircleRoot, writeBlobToWebCircleFolder } from './circleWebMediaSaveRoot';
import { circleApiBaseUrl, resolveAbsoluteCircleMediaUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';

export type { SaveRemoteMediaKind };

function extForUrl(url: string, kind: SaveRemoteMediaKind): string {
  try {
    const path = new URL(url).pathname.split('/').pop() || '';
    const dot = path.lastIndexOf('.');
    if (dot > 0 && dot < path.length - 1) {
      const ext = path.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
      if (ext.length >= 2 && ext.length <= 8) return ext;
    }
  } catch {
    /* ignore */
  }
  if (kind === 'video') return 'mp4';
  if (kind === 'voice') return 'm4a';
  return 'jpg';
}

function triggerWebDownload(blob: Blob, filename: string) {
  if (typeof document === 'undefined') return;
  const objectUrl = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = objectUrl;
  a.download = filename;
  a.rel = 'noopener';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(objectUrl), 60_000);
}

function mediaAuthHeaders(userId: string): Record<string, string> {
  const h = sessionHeaders(userId);
  const out: Record<string, string> = {};
  if (h.Authorization) out.Authorization = h.Authorization;
  const id = h['X-Circle-User-Id'];
  if (id) out['X-Circle-User-Id'] = id;
  return out;
}

function sameOriginAsCircleApi(url: string): boolean {
  try {
    const api = new URL(circleApiBaseUrl());
    const u = new URL(url);
    return u.origin === api.origin;
  } catch {
    return false;
  }
}

/**
 * Saves remote media under `circle/{audio|video|images}/` on device (native app sandbox),
 * and optionally mirrors into the photo library when permission allows.
 * Web/PWA: uses File System Access (`circle/` under a folder you pick) when supported;
 * otherwise downloads like before.
 *
 * `authUserId`: when set, same-origin fetches to the Circle API include session headers
 * (needed on web when media URLs are served from the API host with auth).
 */
export async function saveRemoteMediaItemsToDevice(
  items: Array<{ url: string; messageId: string; kind: SaveRemoteMediaKind }>,
  authUserId?: string | null,
  options?: { mirrorToGallery?: boolean }
): Promise<{ saved: number; failed: number }> {
  /** When false, media is saved only to the app's `circle/` files folder (Downloads-style). */
  const mirrorToGallery = options?.mirrorToGallery !== false;
  let saved = 0;
  let failed = 0;

  if (Platform.OS === 'web') {
    const circleRoot = await getWritableWebCircleRoot().catch(() => null);

    for (const it of items) {
      const raw = typeof it.url === 'string' ? it.url.trim() : '';
      const url = resolveAbsoluteCircleMediaUrl(raw) ?? raw;
      if (!url) {
        failed += 1;
        continue;
      }
      try {
        const sameApi = Boolean(authUserId && sameOriginAsCircleApi(url));
        const headers: Record<string, string> = sameApi && authUserId ? mediaAuthHeaders(authUserId) : {};
        const res = await fetch(url, {
          mode: 'cors',
          credentials: sameApi ? 'include' : 'omit',
          headers,
        });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        const blob = await res.blob();
        const ext = extForUrl(url, it.kind);
        const filename = `circle-${it.messageId}.${ext}`;
        if (circleRoot) {
          await writeBlobToWebCircleFolder(circleRoot, it.kind, filename, blob);
          saved += 1;
        } else {
          const sub = circleMediaSubdirForKind(it.kind);
          triggerWebDownload(blob, `Circle-${sub}-${it.messageId}.${ext}`);
          saved += 1;
        }
      } catch {
        try {
          if (typeof window !== 'undefined') {
            window.open(url, '_blank', 'noopener,noreferrer');
            saved += 1;
          } else {
            failed += 1;
          }
        } catch {
          failed += 1;
        }
      }
    }
    return { saved, failed };
  }

  const layoutRoot = await ensureNativeCircleMediaLayout();
  if (!layoutRoot) {
    failed = items.length;
    return { saved, failed };
  }

  let MediaLibrary: typeof import('expo-media-library') | null = null;
  if (mirrorToGallery) {
    try {
      MediaLibrary = await import('expo-media-library');
    } catch {
      MediaLibrary = null;
    }
  }

  let galleryAllowed = false;
  if (MediaLibrary) {
    const perm = await MediaLibrary.requestPermissionsAsync();
    galleryAllowed = perm.status === 'granted';
  }

  for (const it of items) {
    try {
      const raw = typeof it.url === 'string' ? it.url.trim() : '';
      const url = resolveAbsoluteCircleMediaUrl(raw) ?? raw;
      if (!url) throw new Error('empty');
      const ext = extForUrl(url, it.kind);
      const sub = circleMediaSubdirForKind(it.kind);
      const dest = `${layoutRoot}${sub}/circle-${it.messageId}.${ext}`;
      const dl = await FileSystem.downloadAsync(url, dest);
      if (galleryAllowed && MediaLibrary) {
        try {
          await MediaLibrary.createAssetAsync(dl.uri);
        } catch {
          /* still saved under circle/ */
        }
      }
      saved += 1;
    } catch {
      failed += 1;
    }
  }

  return { saved, failed };
}
