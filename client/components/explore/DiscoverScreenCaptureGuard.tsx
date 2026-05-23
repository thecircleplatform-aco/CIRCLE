import * as ScreenCapture from 'expo-screen-capture';
import { useEffect } from 'react';
import { Platform } from 'react-native';

const CAPTURE_KEY = 'circleDiscoverPeople';

/**
 * Blocks screenshots and screen recording on iOS 13+ and Android (FLAG_SECURE) while active.
 * No-op on web. @see https://docs.expo.dev/versions/latest/sdk/screen-capture/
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
