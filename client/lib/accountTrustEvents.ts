type Listener = () => void;

const listeners = new Set<Listener>();

/** Settings Circle Status should refetch trust after Ghost moderation. */
export function subscribeAccountTrustRefresh(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function notifyAccountTrustRefresh(): void {
  for (const fn of listeners) {
    try {
      fn();
    } catch {
      /* ignore */
    }
  }
}
