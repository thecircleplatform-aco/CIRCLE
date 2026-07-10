import React, { createContext, useContext } from 'react';

import { useCircleLiveRoom } from '../hooks/useCircleLiveRoom';

type CircleLiveRoomContextValue = ReturnType<typeof useCircleLiveRoom>;

const CircleLiveRoomContext = createContext<CircleLiveRoomContextValue | null>(null);

export function CircleLiveRoomProvider({ children }: { children: React.ReactNode }) {
  const value = useCircleLiveRoom();
  return <CircleLiveRoomContext.Provider value={value}>{children}</CircleLiveRoomContext.Provider>;
}

export function useCircleLiveRoomContext(): CircleLiveRoomContextValue {
  const ctx = useContext(CircleLiveRoomContext);
  if (!ctx) {
    throw new Error('useCircleLiveRoomContext must be used within CircleLiveRoomProvider');
  }
  return ctx;
}
