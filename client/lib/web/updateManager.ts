import { Platform } from 'react-native';
import Constants from 'expo-constants';

import { devFastWebBoot } from '../devFastBoot';

export type UpdatePhase = 'idle' | 'checking' | 'available' | 'installing' | 'ready' | 'error';

export type UpdateSnapshot = {
  phase: UpdatePhase;
  message: string;
  progress: number;
  canReload: boolean;
};

type Listener = (snap: UpdateSnapshot) => void;

const STORAGE_KEY = 'circle.web.lastKnownVersion';

let registration: ServiceWorkerRegistration | null = null;
let listeners = new Set<Listener>();
let snapshot: UpdateSnapshot = {
  phase: 'idle',
  message: '',
  progress: 0,
  canReload: false,
};

function emit() {
  for (const fn of listeners) {
    fn(snapshot);
  }
}

function setSnapshot(partial: Partial<UpdateSnapshot>) {
  snapshot = { ...snapshot, ...partial };
  emit();
}

export function subscribeWebUpdates(listener: Listener): () => void {
  listeners.add(listener);
  listener(snapshot);
  return () => {
    listeners.delete(listener);
  };
}

export function getWebUpdateSnapshot(): UpdateSnapshot {
  return snapshot;
}

export function getAppVersion(): string {
  return (
    Constants.expoConfig?.version ||
    (Constants as { nativeAppVersion?: string }).nativeAppVersion ||
    '2.0.0'
  );
}

function readStoredVersion(): string | null {
  if (typeof localStorage === 'undefined') return null;
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeStoredVersion(v: string) {
  if (typeof localStorage === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, v);
  } catch {
    /* ignore */
  }
}

export async function checkForWebUpdate(): Promise<void> {
  if (devFastWebBoot) return;
  if (Platform.OS !== 'web' || typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return;
  }
  setSnapshot({ phase: 'checking', message: 'Checking for updates...', progress: 0.15 });
  try {
    registration = await navigator.serviceWorker.getRegistration();
    if (!registration) {
      registration = await navigator.serviceWorker.register('/sw.js');
    }
    await registration.update();
    const current = getAppVersion();
    const stored = readStoredVersion();
    if (!stored) writeStoredVersion(current);
    setSnapshot({ phase: 'idle', message: '', progress: 0 });
  } catch (e) {
    console.warn('[web-update] check failed', e);
    setSnapshot({ phase: 'error', message: 'Could not check for updates', progress: 0 });
  }
}

export function attachServiceWorkerUpdateListeners(reg: ServiceWorkerRegistration): void {
  if (Platform.OS !== 'web') return;
  registration = reg;

  const onWaiting = () => {
    if (!navigator.serviceWorker?.controller) return;
    setSnapshot({
      phase: 'available',
      message: 'A smoother Circle experience is ready.',
      progress: 1,
      canReload: true,
    });
  };

  if (reg.waiting) onWaiting();

  reg.addEventListener('updatefound', () => {
    const nw = reg.installing;
    if (!nw) return;
    setSnapshot({ phase: 'installing', message: 'Updating your Circle...', progress: 0.35, canReload: false });
    nw.addEventListener('statechange', () => {
      if (nw.state === 'installed') {
        if (navigator.serviceWorker?.controller) {
          setSnapshot({ phase: 'available', message: 'A smoother Circle experience is ready.', progress: 1, canReload: true });
        } else {
          setSnapshot({ phase: 'ready', message: 'Circle is up to date', progress: 1, canReload: false });
          writeStoredVersion(getAppVersion());
        }
      }
    });
  });
}

export function applyWebUpdateReload(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const waiting = registration?.waiting;
  if (waiting) {
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }
  writeStoredVersion(getAppVersion());
  window.location.reload();
}

export function registerWebServiceWorker(): () => void {
  if (devFastWebBoot) return () => {};
  if (Platform.OS !== 'web' || typeof window === 'undefined' || !('serviceWorker' in navigator)) {
    return () => {};
  }

  let cancelled = false;
  let focusHandler: (() => void) | undefined;

  const register = () => {
    navigator.serviceWorker
      .register('/sw.js')
      .then((reg) => {
        if (cancelled) return;
        attachServiceWorkerUpdateListeners(reg);
        focusHandler = () => {
          void reg.update();
        };
        window.addEventListener('focus', focusHandler);
      })
      .catch((err) => {
        console.warn('[pwa] service worker registration failed', err);
      });
  };

  if (typeof document !== 'undefined' && document.readyState === 'complete') {
    register();
  } else {
    window.addEventListener('load', register);
  }

  void checkForWebUpdate();

  return () => {
    cancelled = true;
    window.removeEventListener('load', register);
    if (focusHandler) window.removeEventListener('focus', focusHandler);
  };
}
