import { InteractionManager, Platform } from 'react-native';

export type RunWhenIdleOptions = {
  /** Web `requestIdleCallback` timeout; ignored on native. */
  timeoutMs?: number;
};

/**
 * Runs work after the current interaction / paint, or in a browser idle slice.
 * Use for analytics, secondary storage, and prefs that are not needed for first paint.
 */
export function runWhenIdle(fn: () => void, opts?: RunWhenIdleOptions): { cancel: () => void } {
  const timeoutMs = opts?.timeoutMs ?? 1500;
  let cancelled = false;
  const run = () => {
    if (cancelled) return;
    try {
      fn();
    } catch (e) {
      if (__DEV__) {
        console.warn('[runWhenIdle]', e);
      }
    }
  };

  if (Platform.OS === 'web') {
    if (typeof requestIdleCallback === 'function') {
      const id = requestIdleCallback(() => run(), { timeout: timeoutMs });
      return {
        cancel: () => {
          cancelled = true;
          if (typeof cancelIdleCallback === 'function') cancelIdleCallback(id);
        },
      };
    }
    const t = setTimeout(run, 0);
    return {
      cancel: () => {
        cancelled = true;
        clearTimeout(t);
      },
    };
  }

  void InteractionManager.runAfterInteractions(() => {
    if (!cancelled) run();
  });
  return {
    cancel: () => {
      cancelled = true;
    },
  };
}
