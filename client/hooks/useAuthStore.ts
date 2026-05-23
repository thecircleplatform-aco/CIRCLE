import { useCallback, useSyncExternalStore } from 'react';

import type { CircleSession } from '../lib/circleSession';

type AuthSnapshot = {
  /** Last known session fields for UI (e.g. Circle ID on profile later). */
  session: Pick<
    CircleSession,
    | 'userId'
    | 'displayName'
    | 'chatId'
    | 'circleId'
    | 'email'
    | 'isVerified'
    | 'accessToken'
    | 'requiresCompletion'
    | 'needsOnboarding'
    | 'avatarUrl'
    | 'profileBannerUrl'
    | 'gender'
    | 'country'
  > | null;
};

const listeners = new Set<() => void>();
let snapshot: AuthSnapshot = { session: null };

function emit() {
  listeners.forEach((l) => l());
}

export function getAuthSnapshot(): AuthSnapshot {
  return snapshot;
}

export function setAuthSession(
  next: Pick<
    CircleSession,
    | 'userId'
    | 'displayName'
    | 'chatId'
    | 'circleId'
    | 'email'
    | 'isVerified'
    | 'accessToken'
    | 'requiresCompletion'
    | 'needsOnboarding'
    | 'avatarUrl'
    | 'profileBannerUrl'
    | 'gender'
    | 'country'
  > | null
) {
  snapshot = { session: next };
  emit();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getServerSnapshot(): AuthSnapshot {
  return snapshot;
}

export function useAuthStore() {
  const snap = useSyncExternalStore(subscribe, getAuthSnapshot, getServerSnapshot);
  const setSession = useCallback((s: AuthSnapshot['session']) => {
    setAuthSession(s);
  }, []);
  return { session: snap.session, setSession };
}
