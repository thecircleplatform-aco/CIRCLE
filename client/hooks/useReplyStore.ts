import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type { ReplyTarget } from '../lib/replyTypes';

type Listener = () => void;

const listeners = new Set<Listener>();
let snapshot: ReplyTarget | null = null;

function emit() {
  listeners.forEach((l) => l());
}

export function getReplyTarget(): ReplyTarget | null {
  return snapshot;
}

export function setReplyTarget(next: ReplyTarget | null): void {
  snapshot = next;
  emit();
}

export function clearReplyTarget(): void {
  setReplyTarget(null);
}

function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getServerSnapshot(): ReplyTarget | null {
  return snapshot;
}

/**
 * Lightweight global reply target for the active chat screen.
 * (Replace with room-scoped store when multi-chat ships.)
 */
export function useReplyStore() {
  const replyTarget = useSyncExternalStore(subscribe, () => snapshot, getServerSnapshot);

  const clear = useCallback(() => {
    clearReplyTarget();
  }, []);

  return useMemo(
    () => ({
      replyTarget,
      setReplyTarget,
      clearReplyTarget: clear,
    }),
    [replyTarget, clear]
  );
}
