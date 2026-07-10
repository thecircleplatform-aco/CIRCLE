import React, { useEffect, useState } from 'react';
import { isStudioPreview, startStudioPreviewRuntime, subscribeStudioPreview } from '../../lib/studioPreviewRuntime';

/** Loads workspace overlay and keeps preview in sync with Studio edits. */
export function StudioPreviewBridge({ children }: { children: React.ReactNode }) {
  const [, bump] = useState(0);

  useEffect(() => {
    if (!isStudioPreview()) return undefined;
    const stopRuntime = startStudioPreviewRuntime();
    const unsub = subscribeStudioPreview(() => bump((n) => n + 1));
    return () => {
      unsub();
      stopRuntime();
    };
  }, []);

  return <>{children}</>;
}
