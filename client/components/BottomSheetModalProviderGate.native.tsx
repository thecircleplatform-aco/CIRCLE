import { BottomSheetModalProvider } from '@gorhom/bottom-sheet';
import React from 'react';

export function BottomSheetModalProviderGate({ children }: { children: React.ReactNode }) {
  return <BottomSheetModalProvider>{children}</BottomSheetModalProvider>;
}
