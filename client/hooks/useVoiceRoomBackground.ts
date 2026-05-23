import { useEffect } from 'react';
import { Platform } from 'react-native';

/**
 * On web PWA: pause remote video elements when tab is hidden; keep audio alive.
 */
export function useVoiceRoomBackground() {
  useEffect(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const onVis = () => {
      const hidden = document.visibilityState === 'hidden';
      const videos = document.querySelectorAll('video');
      videos.forEach((v) => {
        if (hidden) {
          try {
            v.pause();
          } catch {
            /* */
          }
        }
      });
    };
    document.addEventListener('visibilitychange', onVis);
    return () => document.removeEventListener('visibilitychange', onVis);
  }, []);
}
