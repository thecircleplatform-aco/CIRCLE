import { useEffect, useRef } from 'react';
import { AppState, type AppStateStatus, Platform } from 'react-native';

import { useSecureChatStore } from './useSecureChatStore';
import { pruneExpiredSessions } from '../lib/secureChat/session';

/**
 * Locks secure sessions when app backgrounds or screen turns off (native).
 */
export function useSecureChatAutoLock(enabled = true): void {
  const lockApp = useSecureChatStore((s) => s.lockApp);
  const lockAll = useSecureChatStore((s) => s.lockAll);
  const global = useSecureChatStore((s) => s.global);
  const bumpSession = useSecureChatStore((s) => s.bumpSession);
  const appState = useRef(AppState.currentState);

  useEffect(() => {
    if (!enabled) return;

    const onChange = (next: AppStateStatus) => {
      const prev = appState.current;
      appState.current = next;

      if (global.lockOnBackground && prev === 'active' && next.match(/inactive|background/)) {
        if (global.appLockEnabled) {
          lockApp();
        } else {
          lockAll();
        }
      }

      if (next === 'active') {
        pruneExpiredSessions();
        bumpSession();
      }
    };

    const sub = AppState.addEventListener('change', onChange);
    return () => sub.remove();
  }, [enabled, global.appLockEnabled, global.lockOnBackground, lockApp, lockAll, bumpSession]);

  useEffect(() => {
    if (!enabled || Platform.OS === 'web') return;
    if (!global.lockOnScreenOff) return;

    const interval = setInterval(() => {
      if (AppState.currentState !== 'active') {
        lockApp();
      }
    }, 2000);

    return () => clearInterval(interval);
  }, [enabled, global.lockOnScreenOff, lockApp]);
}
