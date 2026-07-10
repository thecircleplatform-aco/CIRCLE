import { useEffect } from 'react';
import { Platform } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';

const EXPLORE_GUARD_KEY = 'circleDiscoverPeople';
const PUBLIC_CIRCLE_KEY = 'circlePublicCircle';

/**
 * Re-allows screenshots for public circle pages while Explore browse stays protected.
 * Pairs with {@link DiscoverScreenCaptureGuard}.
 */
export function PublicCircleScreenCaptureAllow({ active = true }: { active?: boolean }) {
  useEffect(() => {
    if (Platform.OS === 'web' || !active) return undefined;
    void ScreenCapture.allowScreenCaptureAsync(EXPLORE_GUARD_KEY);
    void ScreenCapture.allowScreenCaptureAsync(PUBLIC_CIRCLE_KEY);
    return () => {
      void ScreenCapture.preventScreenCaptureAsync(PUBLIC_CIRCLE_KEY);
    };
  }, [active]);

  return null;
}
