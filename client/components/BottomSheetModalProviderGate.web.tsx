import React from 'react';

/** Web must never load `@gorhom/bottom-sheet` (native view / gesture wiring). */
export function BottomSheetModalProviderGate({ children }: { children: React.ReactNode }) {
  return <>{children}</>;
}
