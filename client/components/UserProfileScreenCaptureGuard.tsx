import { usePreventScreenCapture } from 'expo-screen-capture';
import React from 'react';
import { Platform } from 'react-native';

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
  if (Platform.OS === 'web') return null;
  usePreventScreenCapture(keys[variant]);
  return null;
}
