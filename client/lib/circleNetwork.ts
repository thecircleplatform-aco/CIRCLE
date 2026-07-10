import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

export type NetworkSnapshot = {
  isConnected: boolean;
  isInternetReachable: boolean | null;
  type: string | null;
};

let NetInfo: typeof import('@react-native-community/netinfo').default | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  NetInfo = require('@react-native-community/netinfo').default;
}

export function useNetworkSnapshot(): NetworkSnapshot {
  const [snap, setSnap] = useState<NetworkSnapshot>({
    isConnected: Platform.OS === 'web' ? (typeof navigator !== 'undefined' ? navigator.onLine : true) : true,
    isInternetReachable: null,
    type: null,
  });

  useEffect(() => {
    if (Platform.OS === 'web') {
      if (typeof window === 'undefined') return undefined;
      const sync = () => setSnap((s) => ({ ...s, isConnected: navigator.onLine }));
      window.addEventListener('online', sync);
      window.addEventListener('offline', sync);
      sync();
      return () => {
        window.removeEventListener('online', sync);
        window.removeEventListener('offline', sync);
      };
    }
    if (!NetInfo) return undefined;
    const unsub = NetInfo.addEventListener((state) => {
      setSnap({
        isConnected: Boolean(state.isConnected),
        isInternetReachable: state.isInternetReachable ?? null,
        type: state.type ?? null,
      });
    });
    void NetInfo.fetch().then((state) => {
      setSnap({
        isConnected: Boolean(state.isConnected),
        isInternetReachable: state.isInternetReachable ?? null,
        type: state.type ?? null,
      });
    });
    return () => unsub();
  }, []);

  return snap;
}

export function isOfflineSnapshot(snap: NetworkSnapshot): boolean {
  if (!snap.isConnected) return true;
  if (snap.isInternetReachable === false) return true;
  return false;
}
