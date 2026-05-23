import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { io, type Socket } from 'socket.io-client';

import { circleApiBaseUrl } from '../lib/circleApiEnv';
import { runWhenIdle } from '../lib/runWhenIdle';

export type CircleLiveSnapshot = {
  previewViewers?: number;
  memberCount?: number;
  /** Server sets when someone new joins the circle — drive one-shot UI pulse. */
  memberPulseAt?: number;
  ts?: number;
};

type Ctx = {
  liveByCircleId: Record<string, CircleLiveSnapshot>;
  /** Subscribe the shared socket to these circle ids (max 48). */
  syncPreviewSubscription: (circleIds: string[]) => void;
};

const CircleLiveContext = createContext<Ctx | null>(null);

function mergeLivePayload(prev: CircleLiveSnapshot, p: Record<string, unknown>): CircleLiveSnapshot {
  const next: CircleLiveSnapshot = { ...prev };
  if (typeof p.previewViewers === 'number' && Number.isFinite(p.previewViewers)) {
    next.previewViewers = Math.max(0, Math.floor(p.previewViewers));
  }
  if (typeof p.memberCount === 'number' && Number.isFinite(p.memberCount)) {
    next.memberCount = Math.max(0, Math.floor(p.memberCount));
  }
  if (typeof p.memberPulseAt === 'number' && Number.isFinite(p.memberPulseAt)) {
    next.memberPulseAt = p.memberPulseAt;
  }
  if (typeof p.ts === 'number') {
    next.ts = p.ts;
  }
  return next;
}

export function CircleLiveProvider({ children }: { children: React.ReactNode }) {
  const [liveByCircleId, setLiveByCircleId] = useState<Record<string, CircleLiveSnapshot>>({});
  const socketRef = useRef<Socket | null>(null);
  const idsRef = useRef<string[]>([]);
  const subKeyRef = useRef<string>('');

  const applyUpdate = useCallback((payload: unknown) => {
    if (!payload || typeof payload !== 'object') return;
    const p = payload as Record<string, unknown>;
    const circleId = typeof p.circleId === 'string' ? p.circleId.trim() : '';
    if (!circleId) return;
    setLiveByCircleId((prev) => ({
      ...prev,
      [circleId]: mergeLivePayload(prev[circleId] || {}, p),
    }));
  }, []);

  useEffect(() => {
    const url = circleApiBaseUrl();
    const s = io(url, {
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 900,
      timeout: 20000,
    });
    socketRef.current = s;

    const flushSubscribe = () => {
      const ids = idsRef.current;
      s.emit('circle_preview_subscribe', { circleIds: ids.slice(0, 48) });
    };

    const onConnect = () => {
      flushSubscribe();
    };

    s.on('connect', onConnect);
    s.on('circle_live_update', applyUpdate);
    if (s.connected) flushSubscribe();

    return () => {
      s.off('connect', onConnect);
      s.off('circle_live_update', applyUpdate);
      s.disconnect();
      socketRef.current = null;
    };
  }, [applyUpdate]);

  const syncPreviewSubscription = useCallback((circleIds: string[]) => {
    const uniq: string[] = [];
    const seen = new Set<string>();
    for (const raw of circleIds) {
      const id = String(raw || '').trim();
      if (!id || seen.has(id)) continue;
      seen.add(id);
      uniq.push(id);
      if (uniq.length >= 48) break;
    }
    idsRef.current = uniq;
    const key = uniq.join('\0');
    if (key === subKeyRef.current && socketRef.current?.connected) return;
    subKeyRef.current = key;
    if (socketRef.current?.connected) {
      socketRef.current.emit('circle_preview_subscribe', { circleIds: uniq });
    }
  }, []);

  const value = useMemo<Ctx>(
    () => ({ liveByCircleId, syncPreviewSubscription }),
    [liveByCircleId, syncPreviewSubscription]
  );

  return <CircleLiveContext.Provider value={value}>{children}</CircleLiveContext.Provider>;
}

export function useCircleLiveSnapshot(circleId: string): CircleLiveSnapshot | null {
  const ctx = useContext(CircleLiveContext);
  if (!ctx || !circleId) return null;
  return ctx.liveByCircleId[circleId] ?? null;
}

export function useCircleLiveMap(): Record<string, CircleLiveSnapshot> {
  const ctx = useContext(CircleLiveContext);
  return ctx?.liveByCircleId ?? {};
}

export function useCircleLiveSyncDiscoverIds(circleIds: string[]) {
  const ctx = useContext(CircleLiveContext);
  const latestIdsRef = useRef(circleIds);
  latestIdsRef.current = circleIds;
  const key = circleIds.join('\0');
  useEffect(() => {
    if (!ctx) return;
    const { cancel } = runWhenIdle(() => {
      ctx.syncPreviewSubscription(latestIdsRef.current);
    });
    return cancel;
  }, [ctx, key]);
}
