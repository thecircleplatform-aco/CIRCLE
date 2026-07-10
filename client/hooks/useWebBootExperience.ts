import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

function isDesktopBundledShell(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  return String(window.location.hostname || '').toLowerCase() === 'circle.local';
}

function readBrowserOnline(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return true;
  if (isDesktopBundledShell()) return true;
  return navigator.onLine;
}

import type { SplashState } from '../components/web/splash/SplashSystem';
import { devFastWebBoot, fastWebBoot } from '../lib/devFastBoot';
import {
  getWebUpdateSnapshot,
  subscribeWebUpdates,
  type UpdateSnapshot,
} from '../lib/web/updateManager';

type Options = {
  isReady: boolean;
  isAuthenticated: boolean;
  initSplashState?: SplashState;
};

/**
 * Maps connectivity + SW update + app init into splash states for mobile web.
 */
export function useWebBootExperience({ isReady, isAuthenticated, initSplashState = 'cold' }: Options) {
  const [splashState, setSplashState] = useState<SplashState>(initSplashState);
  const [online, setOnline] = useState(readBrowserOnline);
  const [updateSnap, setUpdateSnap] = useState<UpdateSnapshot>(() =>
    Platform.OS === 'web' ? getWebUpdateSnapshot() : { phase: 'idle', message: '', progress: 0, canReload: false }
  );
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
    const onOnline = () => {
      setOnline(true);
      setSplashState((s) => (s === 'offline' ? 'reconnecting' : s));
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      reconnectTimer.current = setTimeout(() => {
        setSplashState((s) => (s === 'reconnecting' ? (isAuthenticated ? 'syncing' : 'cold') : s));
      }, 1200);
    };
    const onOffline = () => {
      if (isDesktopBundledShell()) return;
      setOnline(false);
      setSplashState('offline');
    };
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
    };
  }, [isAuthenticated]);

  useEffect(() => {
    if (Platform.OS !== 'web') return undefined;
    return subscribeWebUpdates(setUpdateSnap);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || !isReady) return;
    if (updateSnap.phase === 'installing' || updateSnap.phase === 'available') {
      setSplashState('updating');
      return;
    }
    if (!online) {
      setSplashState('offline');
      return;
    }
    if (!isAuthenticated) {
      setSplashState('auth');
      return;
    }
    if (devFastWebBoot || fastWebBoot) {
      setSplashState('cold');
      return undefined;
    }
    setSplashState('syncing');
    const t = setTimeout(() => setSplashState('cold'), 600);
    return () => clearTimeout(t);
  }, [isReady, isAuthenticated, online, updateSnap.phase]);

  const resolveBootSplash = useCallback((): SplashState => {
    if (!online) return 'offline';
    if (updateSnap.phase === 'installing' || updateSnap.phase === 'available') return 'updating';
    if (!isReady) return initSplashState;
    if (!isAuthenticated) return 'auth';
    return 'syncing';
  }, [online, updateSnap.phase, isReady, isAuthenticated, initSplashState]);

  return {
    splashState,
    setSplashState,
    online,
    updateSnap,
    resolveBootSplash,
  };
}
