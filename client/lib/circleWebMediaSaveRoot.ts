import type { SaveRemoteMediaKind } from './circleMediaFolders';
import { circleMediaSubdirForKind } from './circleMediaFolders';

const IDB_NAME = 'circle-fs-v1';
const IDB_STORE = 'handles';
const IDB_KEY = 'circleMediaRoot';

function idbOpen(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(IDB_NAME, 1);
    req.onerror = () => reject(req.error ?? new Error('indexedDB open failed'));
    req.onsuccess = () => resolve(req.result);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
  });
}

async function idbGetHandle(): Promise<FileSystemDirectoryHandle | null> {
  try {
    const db = await idbOpen();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(IDB_KEY);
      req.onsuccess = () => resolve((req.result as FileSystemDirectoryHandle | undefined) ?? null);
      req.onerror = () => reject(req.error ?? new Error('idb get failed'));
    });
  } catch {
    return null;
  }
}

async function idbPutHandle(handle: FileSystemDirectoryHandle): Promise<void> {
  const db = await idbOpen();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(IDB_STORE, 'readwrite');
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error ?? new Error('idb put failed'));
    tx.objectStore(IDB_STORE).put(handle, IDB_KEY);
  });
}

async function ensureCircleSubdirs(circleDir: FileSystemDirectoryHandle): Promise<void> {
  await circleDir.getDirectoryHandle('audio', { create: true });
  await circleDir.getDirectoryHandle('video', { create: true });
  await circleDir.getDirectoryHandle('images', { create: true });
  await circleDir.getDirectoryHandle('stickers', { create: true });
}

type WebDirPickerWindow = Window & {
  showDirectoryPicker?: (options?: { mode?: 'read' | 'readwrite' }) => Promise<FileSystemDirectoryHandle>;
};

function webWin(): WebDirPickerWindow | null {
  return typeof window !== 'undefined' ? (window as WebDirPickerWindow) : null;
}

function supportsWebDirectorySave(): boolean {
  const w = webWin();
  return Boolean(w && typeof indexedDB !== 'undefined' && typeof w.showDirectoryPicker === 'function');
}

/**
 * Returns a writable `circle/` directory (with `audio`, `video`, `images`, `stickers` children).
 * Uses a stored handle when permission is still granted; otherwise prompts once via
 * `showDirectoryPicker` (must run from a user gesture).
 */
export async function getWritableWebCircleRoot(): Promise<FileSystemDirectoryHandle | null> {
  if (!supportsWebDirectorySave()) return null;

  const win = webWin();
  if (!win) return null;

  let handle = await idbGetHandle();
  if (handle) {
    try {
      const h = handle as FileSystemDirectoryHandle & {
        queryPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
        requestPermission?: (d: { mode: 'readwrite' }) => Promise<PermissionState>;
      };
      let perm =
        typeof h.queryPermission === 'function' ? await h.queryPermission({ mode: 'readwrite' }) : 'granted';
      if (perm !== 'granted' && typeof h.requestPermission === 'function') {
        perm = await h.requestPermission({ mode: 'readwrite' });
      }
      if (perm === 'granted') {
        await ensureCircleSubdirs(handle);
        return handle;
      }
    } catch {
      handle = null;
    }
  }

  try {
    const parent = await win.showDirectoryPicker!({ mode: 'readwrite' });
    const circleDir = await parent.getDirectoryHandle('circle', { create: true });
    await ensureCircleSubdirs(circleDir);
    await idbPutHandle(circleDir);
    return circleDir;
  } catch {
    return null;
  }
}

export async function writeBlobToWebCircleFolder(
  circleRoot: FileSystemDirectoryHandle,
  kind: SaveRemoteMediaKind,
  filename: string,
  blob: Blob
): Promise<void> {
  const subName = circleMediaSubdirForKind(kind);
  const sub = await circleRoot.getDirectoryHandle(subName, { create: true });
  const fileHandle = await sub.getFileHandle(filename, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(blob);
  await writable.close();
}
