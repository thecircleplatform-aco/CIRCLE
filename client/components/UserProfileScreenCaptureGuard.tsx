import { usePreventScreenCapture } from 'expo-screen-capture';
import React from 'react';

const keys = {
  stack: 'circleUserProfileStack',
  modal: 'circleUserProfileModal',
  self: 'circleUserProfileSelf',
} as const;

/**
 * While mounted, blocks screenshots and screen recording on iOS 13+ and Android (FLAG_SECURE).
 * @see https://docs.expo.dev/versions/latest/sdk/screen-capture/
 */
export function UserProfileScreenCaptureGuard({ variant }: { variant: 'stack' | 'modal' | 'self' }) {
  usePreventScreenCapture(keys[variant]);
  return null;
}
