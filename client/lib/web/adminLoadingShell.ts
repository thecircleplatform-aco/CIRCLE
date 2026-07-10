import { Platform } from 'react-native';

import { isAdminSecureApp, isAdminWebApp } from '../adminWebOrigin';

type AdminBootApi = {
  setProgress?: (percent: number, status?: string) => void;
  mark?: (phase: 'react' | 'shell' | 'dashboard' | 'ready') => void;
  dismiss?: () => void;
};

function bootApi(): AdminBootApi | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  return (window as unknown as { circleAdminBoot?: AdminBootApi }).circleAdminBoot ?? null;
}

export function isAdminBootShellActive(): boolean {
  return isAdminWebApp() || isAdminSecureApp();
}

/** Update HTML admin splash progress (1–100). */
export function reportAdminBootProgress(percent: number, status?: string) {
  if (!isAdminBootShellActive()) return;
  bootApi()?.setProgress?.(percent, status);
}

/** Named boot phases mapped in admin-boot-progress.js */
export function markAdminBootPhase(phase: 'react' | 'shell' | 'dashboard' | 'ready') {
  if (!isAdminBootShellActive()) return;
  bootApi()?.mark?.(phase);
}

export function dismissAdminBootSplash() {
  if (!isAdminBootShellActive()) return;
  bootApi()?.dismiss?.();
}
