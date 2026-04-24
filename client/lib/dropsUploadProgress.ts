import { useSyncExternalStore } from 'react';
import { io, type Socket } from 'socket.io-client';
import { circleApiBaseUrl } from './circleApiEnv';
import { getMemoryAccessToken } from './circleSession';

type Snapshot = {
  active: boolean;
  label: string;
  phase: 'preparing' | 'uploading' | 'processing' | 'done' | 'error';
  percentage: number;
  loadedBytes: number;
  totalBytes: number;
  etaSec: number | null;
  message: string;
  updatedAt: number;
  history: Array<{
    id: number;
    label: string;
    status: 'done' | 'error';
    percentage: number;
    message: string;
    finishedAt: number;
    canRetry: boolean;
  }>;
};

type UploadProgressPayload = {
  label?: string;
  phase?: Snapshot['phase'];
  percentage?: number;
  loadedBytes?: number;
  totalBytes?: number;
  etaSec?: number | null;
  message?: string;
};

const listeners = new Set<() => void>();
let snapshot: Snapshot = {
  active: false,
  label: 'Drop upload',
  phase: 'preparing',
  percentage: 0,
  loadedBytes: 0,
  totalBytes: 0,
  etaSec: null,
  message: '',
  updatedAt: 0,
  history: [],
};
let activeUploadId = 0;
let transferStartTs = 0;
let socket: Socket | null = null;
let socketToken = '';
const retryActions = new Map<number, () => Promise<unknown> | unknown>();
const historyTimers = new Map<number, ReturnType<typeof setTimeout>>();

function emit() {
  listeners.forEach((l) => l());
}

function clampPct(v: number): number {
  if (!Number.isFinite(v)) return 0;
  return Math.max(0, Math.min(100, Math.round(v)));
}

function applyPatch(payload: UploadProgressPayload) {
  snapshot = {
    ...snapshot,
    ...(payload.label != null ? { label: payload.label } : null),
    ...(payload.phase != null ? { phase: payload.phase } : null),
    ...(payload.percentage != null ? { percentage: clampPct(payload.percentage) } : null),
    ...(payload.loadedBytes != null ? { loadedBytes: Math.max(0, payload.loadedBytes) } : null),
    ...(payload.totalBytes != null ? { totalBytes: Math.max(0, payload.totalBytes) } : null),
    ...(payload.etaSec !== undefined ? { etaSec: payload.etaSec } : null),
    ...(payload.message != null ? { message: payload.message } : null),
    active: payload.phase === 'done' || payload.phase === 'error' ? false : true,
    updatedAt: Date.now(),
  };
  emit();
}

function pushHistory(entry: {
  id: number;
  label: string;
  status: 'done' | 'error';
  percentage: number;
  message: string;
  canRetry: boolean;
}) {
  const existingTimer = historyTimers.get(entry.id);
  if (existingTimer) clearTimeout(existingTimer);
  snapshot = {
    ...snapshot,
    history: [
      { ...entry, finishedAt: Date.now() },
      ...snapshot.history,
    ].slice(0, 3),
    updatedAt: Date.now(),
  };
  emit();
  const timer = setTimeout(() => {
    snapshot = {
      ...snapshot,
      history: snapshot.history.filter((h) => h.id !== entry.id),
      updatedAt: Date.now(),
    };
    emit();
    historyTimers.delete(entry.id);
  }, 30_000);
  historyTimers.set(entry.id, timer);
}

function emitSocketProgress(payload: UploadProgressPayload) {
  if (!socket || !socket.connected) return;
  socket.emit('drops_upload_progress', payload);
}

export function connectDropsUploadSocket(explicitAccessToken?: string | null) {
  const tok = (explicitAccessToken || getMemoryAccessToken() || '').trim();
  if (!tok) return;
  if (socket && socket.connected && socketToken === tok) return;
  if (socket && socketToken !== tok) {
    socket.disconnect();
    socket = null;
  }
  const s = io(circleApiBaseUrl(), {
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: Infinity,
    reconnectionDelay: 800,
    timeout: 20000,
  });
  socket = s;
  socketToken = tok;
  const identify = () => {
    s.emit('identify_app', { accessToken: tok }, () => {
      /* ack optional */
    });
  };
  s.on('connect', identify);
  s.on('drops_upload_progress', (payload: UploadProgressPayload) => applyPatch(payload));
}

export function beginDropUpload(
  label: string,
  totalBytes: number,
  opts?: { retry?: () => Promise<unknown> | unknown }
) {
  activeUploadId += 1;
  transferStartTs = Date.now();
  if (opts?.retry) retryActions.set(activeUploadId, opts.retry);
  applyPatch({
    label,
    phase: 'preparing',
    percentage: 1,
    loadedBytes: 0,
    totalBytes,
    etaSec: null,
    message: 'Preparing upload...',
  });
  emitSocketProgress({
    label,
    phase: 'preparing',
    percentage: 1,
    loadedBytes: 0,
    totalBytes,
    etaSec: null,
    message: 'Preparing upload...',
  });
  return activeUploadId;
}

export function updateDropUpload(uploadId: number, loadedBytes: number, totalBytes: number, phase: Snapshot['phase'] = 'uploading') {
  if (uploadId !== activeUploadId) return;
  const pct = totalBytes > 0 ? (loadedBytes / totalBytes) * 100 : 0;
  const elapsedSec = Math.max(0.1, (Date.now() - transferStartTs) / 1000);
  const speed = loadedBytes / elapsedSec;
  const remaining = Math.max(0, totalBytes - loadedBytes);
  const etaSec = speed > 0 ? Math.ceil(remaining / speed) : null;
  const payload: UploadProgressPayload = {
    phase,
    percentage: pct,
    loadedBytes,
    totalBytes,
    etaSec,
    message: phase === 'uploading' ? 'Uploading...' : 'Processing...',
  };
  applyPatch(payload);
  emitSocketProgress(payload);
}

export function completeDropUpload(uploadId: number) {
  if (uploadId !== activeUploadId) return;
  retryActions.delete(uploadId);
  const payload: UploadProgressPayload = {
    phase: 'done',
    percentage: 100,
    loadedBytes: snapshot.totalBytes || snapshot.loadedBytes,
    totalBytes: snapshot.totalBytes || snapshot.loadedBytes,
    etaSec: 0,
    message: 'Upload complete',
  };
  applyPatch(payload);
  emitSocketProgress(payload);
  pushHistory({
    id: uploadId,
    label: snapshot.label || 'Drop upload',
    status: 'done',
    percentage: 100,
    message: 'Upload complete',
    canRetry: false,
  });
}

export function failDropUpload(uploadId: number, message: string) {
  if (uploadId !== activeUploadId) return;
  const payload: UploadProgressPayload = {
    phase: 'error',
    message: message || 'Upload failed',
  };
  applyPatch(payload);
  emitSocketProgress(payload);
  pushHistory({
    id: uploadId,
    label: snapshot.label || 'Drop upload',
    status: 'error',
    percentage: snapshot.percentage || 0,
    message: message || 'Upload failed',
    canRetry: retryActions.has(uploadId),
  });
}

export async function retryDropUpload(uploadId: number): Promise<boolean> {
  const retry = retryActions.get(uploadId);
  if (!retry) return false;
  try {
    await retry();
    return true;
  } catch {
    return false;
  }
}

export function useDropsUploadProgress() {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => snapshot,
    () => snapshot
  );
}
