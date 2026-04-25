import * as FileSystem from 'expo-file-system';
import { Platform } from 'react-native';

import { circleApiBaseUrl, resolveAbsoluteCircleMediaUrl } from './circleApiEnv';
import { sessionHeaders } from './circleSession';

export type SaveRemoteMediaKind = 'image' | 'video' | 'voice';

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
 * Saves remote media into the device gallery (native) or downloads files (web).
 * Best-effort: continues on per-item failure.
 *
 * `authUserId`: when set, same-origin fetches to the Circle API include session headers
 * (needed on web when media URLs are served from the API host with auth).
 */
export async function saveRemoteMediaItemsToDevice(
  items: Array<{ url: string; messageId: string; kind: SaveRemoteMediaKind }>,
  authUserId?: string | null
): Promise<{ saved: number; failed: number }> {
  let saved = 0;
  let failed = 0;

  if (Platform.OS === 'web') {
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
        triggerWebDownload(blob, `circle-${it.messageId}.${ext}`);
        saved += 1;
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

  let MediaLibrary: typeof import('expo-media-library');
  try {
    MediaLibrary = await import('expo-media-library');
  } catch {
    failed = items.length;
    return { saved, failed };
  }

  const perm = await MediaLibrary.requestPermissionsAsync();
  if (perm.status !== 'granted') {
    failed = items.length;
    return { saved, failed };
  }

  const cacheDir = FileSystem.cacheDirectory;
  if (!cacheDir) {
    failed = items.length;
    return { saved, failed };
  }

  for (const it of items) {
    try {
      const raw = typeof it.url === 'string' ? it.url.trim() : '';
      const url = resolveAbsoluteCircleMediaUrl(raw) ?? raw;
      if (!url) throw new Error('empty');
      const ext = extForUrl(url, it.kind);
      const dest = `${cacheDir}circle-save-${it.messageId}.${ext}`;
      const dl = await FileSystem.downloadAsync(url, dest);
      await MediaLibrary.createAssetAsync(dl.uri);
      saved += 1;
    } catch {
      failed += 1;
    }
  }

  return { saved, failed };
}
