import { Platform } from 'react-native';

import type { MediaKind, WebMediaPick } from './mediaClipTypes';

type CachedRow = {
  id: string;
  name: string;
  mimeType: string;
  kind: MediaKind;
  savedAt: number;
  thumbDataUrl: string | null;
  blob: Blob;
};

const DB_NAME = 'circle-device-media-v1';
const STORE = 'recent';
const MAX_ITEMS = 120;

declare global {
  interface Window {
    chrome?: {
      webview?: {
        postMessage?: (message: unknown) => void;
        addEventListener?: (type: 'message', handler: (event: { data: unknown }) => void) => void;
        removeEventListener?: (type: 'message', handler: (event: { data: unknown }) => void) => void;
      };
    };
  }
}

function isWeb(): boolean {
  return Platform.OS === 'web' && typeof indexedDB !== 'undefined';
}

function classifyMime(mimeType: string, name: string): MediaKind {
  const t = (mimeType || '').toLowerCase();
  const n = (name || '').toLowerCase();
  if (t.startsWith('video/') || /\.(mp4|mov|webm|mkv|avi|m4v)$/.test(n)) return 'video';
  if (t.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac|wma)$/.test(n)) return 'audio';
  return 'photo';
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE)) {
        const store = db.createObjectStore(STORE, { keyPath: 'id' });
        store.createIndex('savedAt', 'savedAt', { unique: false });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error('IndexedDB open failed'));
  });
}

async function thumbForPhotoBlob(blob: Blob): Promise<string | null> {
  if (typeof document === 'undefined') return null;
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        const size = 128;
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        const scale = Math.max(size / img.width, size / img.height);
        const w = img.width * scale;
        const h = img.height * scale;
        ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      } catch {
        resolve(null);
      } finally {
        URL.revokeObjectURL(url);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(null);
    };
    img.src = url;
  });
}

function rowToPick(row: CachedRow): WebMediaPick {
  const uri = URL.createObjectURL(row.blob);
  const isVideo = row.kind === 'video';
  const isAudio = row.kind === 'audio';
  return {
    key: row.id,
    uri,
    thumbUri: row.thumbDataUrl || (isAudio || isVideo ? undefined : uri),
    isVideo,
    isAudio,
    kind: row.kind,
    name: row.name,
  };
}

function normalizeNativeShellItem(raw: unknown): WebMediaPick | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.key !== 'string' || typeof r.uri !== 'string') return null;
  const kind =
    r.kind === 'video' || r.kind === 'audio' || r.kind === 'photo'
      ? r.kind
      : r.isVideo
        ? 'video'
        : r.isAudio
          ? 'audio'
          : 'photo';
  return {
    key: r.key,
    uri: r.uri,
    thumbUri: typeof r.thumbUri === 'string' ? r.thumbUri : undefined,
    isVideo: kind === 'video',
    isAudio: kind === 'audio',
    kind,
    name: typeof r.name === 'string' && r.name.length > 0 ? r.name : 'Media',
  };
}

export function loadNativeShellRecentMedia(timeoutMs = 2500): Promise<WebMediaPick[]> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return Promise.resolve([]);
  const webview = window.chrome?.webview;
  if (!webview?.postMessage || !webview.addEventListener || !webview.removeEventListener) {
    return Promise.resolve([]);
  }
  return new Promise((resolve) => {
    let settled = false;
    const done = (items: WebMediaPick[]) => {
      if (settled) return;
      settled = true;
      webview.removeEventListener?.('message', onMessage);
      clearTimeout(timer);
      resolve(items);
    };
    const onMessage = (event: { data: unknown }) => {
      const data = typeof event.data === 'string' ? safeJsonParse(event.data) : event.data;
      if (!data || typeof data !== 'object') return;
      const d = data as Record<string, unknown>;
      if (d.type !== 'circle:recentDeviceMedia' || !Array.isArray(d.items)) return;
      done(d.items.map(normalizeNativeShellItem).filter(Boolean) as WebMediaPick[]);
    };
    const timer = setTimeout(() => done([]), timeoutMs);
    webview.addEventListener('message', onMessage);
    webview.postMessage({ type: 'circle:listRecentDeviceMedia' });
  });
}

function safeJsonParse(value: string): unknown {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

export async function loadCachedDeviceMedia(): Promise<WebMediaPick[]> {
  if (!isWeb()) return [];
  try {
    const db = await openDb();
    const rows = await new Promise<CachedRow[]>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readonly');
      const store = tx.objectStore(STORE);
      const idx = store.index('savedAt');
      const req = idx.openCursor(null, 'prev');
      const out: CachedRow[] = [];
      req.onsuccess = () => {
        const cursor = req.result;
        if (!cursor || out.length >= MAX_ITEMS) {
          resolve(out);
          return;
        }
        out.push(cursor.value as CachedRow);
        cursor.continue();
      };
      req.onerror = () => reject(req.error ?? new Error('read failed'));
    });
    db.close();
    return rows.map(rowToPick);
  } catch {
    return [];
  }
}

export async function cacheDeviceMediaFiles(files: File[]): Promise<WebMediaPick[]> {
  if (!isWeb() || !files.length) return [];
  const db = await openDb();
  const picks: WebMediaPick[] = [];
  const now = Date.now();

  for (let i = 0; i < files.length; i += 1) {
    const file = files[i]!;
    const kind = classifyMime(file.type, file.name);
    const id = `dev-${file.name}-${file.size}-${file.lastModified}-${i}`;
    let thumbDataUrl: string | null = null;
    if (kind === 'photo') {
      thumbDataUrl = await thumbForPhotoBlob(file);
    }
    const row: CachedRow = {
      id,
      name: file.name || (kind === 'video' ? 'Video' : kind === 'audio' ? 'Audio' : 'Photo'),
      mimeType: file.type || 'application/octet-stream',
      kind,
      savedAt: now + i,
      thumbDataUrl,
      blob: file,
    };
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      tx.objectStore(STORE).put(row);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('write failed'));
    });
    picks.push(rowToPick(row));
  }

  // Trim old rows beyond MAX_ITEMS
  const all = await new Promise<CachedRow[]>((resolve, reject) => {
    const tx = db.transaction(STORE, 'readonly');
    const idx = tx.objectStore(STORE).index('savedAt');
    const req = idx.openCursor(null, 'prev');
    const out: CachedRow[] = [];
    req.onsuccess = () => {
      const cursor = req.result;
      if (!cursor) {
        resolve(out);
        return;
      }
      out.push(cursor.value as CachedRow);
      cursor.continue();
    };
    req.onerror = () => reject(req.error ?? new Error('trim read failed'));
  });
  if (all.length > MAX_ITEMS) {
    const stale = all.slice(MAX_ITEMS);
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, 'readwrite');
      const store = tx.objectStore(STORE);
      for (const row of stale) store.delete(row.id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error ?? new Error('trim delete failed'));
    });
  }

  db.close();
  return picks;
}

export function webPickFromImagePickerAsset(a: {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  type?: string | null;
}, index: number): WebMediaPick {
  const name = a.fileName || 'Media';
  const mime = typeof a.mimeType === 'string' ? a.mimeType : '';
  const kind =
    a.type === 'video' || mime.startsWith('video/')
      ? 'video'
      : mime.startsWith('audio/') || a.type === 'audio'
        ? 'audio'
        : 'photo';
  return {
    key: `picker-${a.uri}-${index}-${Date.now()}`,
    uri: a.uri,
    isVideo: kind === 'video',
    isAudio: kind === 'audio',
    kind,
    name,
  };
}
