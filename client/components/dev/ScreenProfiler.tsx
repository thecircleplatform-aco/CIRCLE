import React, { Profiler, useCallback } from 'react';
import { InteractionManager, Platform } from 'react-native';

/**
 * Dev-only React Profiler around a screen. Logs commit cost to the console after idle
 * so logging does not steal time from the commit phase.
 */
export function ScreenProfiler({ id, children }: { id: string; children: React.ReactNode }) {
  const onRender = useCallback<React.ProfilerOnRenderCallback>(
    (profilerId, phase, actualDuration, baseDuration) => {
      if (!__DEV__) return;
      const line = `[Profiler:${profilerId}] ${phase} actual=${actualDuration.toFixed(1)}ms base=${baseDuration.toFixed(1)}ms`;
      const log = () => {
        if (__DEV__) console.log(line);
      };
      if (Platform.OS === 'web' && typeof requestIdleCallback === 'function') {
        requestIdleCallback(log, { timeout: 1200 });
      } else {
        void InteractionManager.runAfterInteractions(log);
      }
    },
    []
  );

  if (!__DEV__) {
    return <>{children}</>;
  }
  return (
    <Profiler id={id} onRender={onRender}>
      {children}
    </Profiler>
  );
}
