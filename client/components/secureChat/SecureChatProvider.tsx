import React, { useEffect } from 'react';

import { useSecureChatAutoLock } from '../../hooks/useSecureChatAutoLock';
import { useSecureChatStore } from '../../hooks/useSecureChatStore';

type Props = {
  children: React.ReactNode;
  enabled?: boolean;
};

/** Hydrates secure chat state and wires app-wide auto-lock. */
export function SecureChatProvider({ children, enabled = true }: Props) {
  const hydrate = useSecureChatStore((s) => s.hydrate);
  const hydrated = useSecureChatStore((s) => s.hydrated);

  useSecureChatAutoLock(enabled && hydrated);

  useEffect(() => {
    if (!enabled) return;
    void hydrate();
  }, [enabled, hydrate]);

  return <>{children}</>;
}
