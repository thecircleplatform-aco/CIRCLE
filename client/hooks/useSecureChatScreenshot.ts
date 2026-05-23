import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Platform } from 'react-native';
import * as ScreenCapture from 'expo-screen-capture';

import type { ScreenshotPolicy } from '../lib/secureChat/types';

/**
 * Screenshot / screen-capture protection for secure chats.
 */
export function useSecureChatScreenshot(
  active: boolean,
  policy: ScreenshotPolicy,
  onScreenshotDetected?: () => void
): { blurred: boolean } {
  const [blurred, setBlurred] = useState(false);
  const policyRef = useRef(policy);
  policyRef.current = policy;

  useEffect(() => {
    if (!active || policy === 'allow') return;

    const key = 'circle-secure-chat';
    if (Platform.OS !== 'web' && policy === 'block') {
      void ScreenCapture.preventScreenCaptureAsync(key);
    }

    let sub: { remove: () => void } | undefined;
    if (Platform.OS === 'ios' && ScreenCapture.addScreenshotListener) {
      sub = ScreenCapture.addScreenshotListener(() => {
        onScreenshotDetected?.();
        if (policyRef.current === 'warn') {
          Alert.alert(
            'Screenshot detected',
            'This secure conversation may contain private content. Be careful sharing your screen.'
          );
        }
        if (policyRef.current === 'block' || policyRef.current === 'warn') {
          setBlurred(true);
          setTimeout(() => setBlurred(false), 2500);
        }
      });
    }

    return () => {
      if (Platform.OS !== 'web' && policy === 'block') {
        void ScreenCapture.allowScreenCaptureAsync(key);
      }
      sub?.remove();
    };
  }, [active, policy, onScreenshotDetected]);

  useEffect(() => {
    if (!active) return;
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active' && policy !== 'allow') {
        setBlurred(false);
      }
    });
    return () => sub.remove();
  }, [active, policy]);

  return { blurred };
}
