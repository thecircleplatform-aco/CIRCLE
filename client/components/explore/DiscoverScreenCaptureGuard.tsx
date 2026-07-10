import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const CAPTURE_KEY = 'circleDiscoverPeople';

/**
 * Blocks screenshots on Explore browse (People + Circles lists).
 * Public circle detail pages opt out via {@link PublicCircleScreenCaptureAllow}.
 */
export function DiscoverScreenCaptureGuard({ active = true }: { active?: boolean }) {
  useEffect(() => {
    if (Platform.OS === 'web' || !active) return undefined;
    void ScreenCapture.preventScreenCaptureAsync(CAPTURE_KEY);
    return () => {
      void ScreenCapture.allowScreenCaptureAsync(CAPTURE_KEY);
    };
  }, [active]);

  return null;
}
