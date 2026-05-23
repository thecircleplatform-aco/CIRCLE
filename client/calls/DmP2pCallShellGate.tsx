import React from 'react';

import { isExpoGo } from '../lib/webVisualSafe';

/**
 * Expo Go has no @cloudflare/react-native-webrtc — skip loading DmP2pCallShell entirely.
 * Use a dev client build (`expo run:android`) for voice/video calls.
 */
export function DmP2pCallShellGate() {
  if (isExpoGo()) {
    return null;
  }
  const { DmP2pCallShell } = require('./DmP2pCallShell') as typeof import('./DmP2pCallShell');
  return <DmP2pCallShell />;
}
