import { Platform } from 'react-native';

import { isNativeDesktopWeb } from '../circleApiEnv';
import type { PublicHomepageLink } from '../publicHomepageApi';
import { isMobileWeb } from '../webVisualSafe';

/** True when Circle is opened from an installed home-screen / PWA shell. */
export function isInstalledWebApp(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  try {
    if (window.matchMedia('(display-mode: standalone)').matches) return true;
    if (window.matchMedia('(display-mode: minimal-ui)').matches) return true;
    if ((navigator as Navigator & { standalone?: boolean }).standalone === true) return true;
  } catch {
    // ignore
  }
  return false;
}

export function isIosMobileWeb(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return /iPhone|iPad|iPod/i.test(navigator.userAgent);
}

export function isAndroidMobileWeb(): boolean {
  if (Platform.OS !== 'web' || typeof navigator === 'undefined') return false;
  return /Android/i.test(navigator.userAgent);
}

const DEV_INSTALL_GATE_KEY = 'circle:dev:installGate';

/** Localhost-only test hook: `/?installGate=1` — call early before SPA routing strips the query. */
export function captureInstallGateTestFlagFromUrl(): void {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return;
  const host = String(window.location.hostname || '').toLowerCase();
  if (host !== 'localhost' && host !== '127.0.0.1') return;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('installGate') === '1') {
      window.sessionStorage.setItem(DEV_INSTALL_GATE_KEY, '1');
    }
  } catch {
    // ignore
  }
}

/** Localhost-only test hook: `/?installGate=1` */
function installGateForcedForLocalTest(): boolean {
  if (typeof window === 'undefined') return false;
  const host = String(window.location.hostname || '').toLowerCase();
  if (host !== 'localhost' && host !== '127.0.0.1') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('installGate') === '1') {
      window.sessionStorage.setItem(DEV_INSTALL_GATE_KEY, '1');
      return true;
    }
    return window.sessionStorage.getItem(DEV_INSTALL_GATE_KEY) === '1';
  } catch {
    return false;
  }
}

/** Mobile browser tab — not native app, not installed PWA, not desktop shell. */
export function shouldShowMobileWebInstallGate(): boolean {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (isNativeDesktopWeb()) return false;
  if (installGateForcedForLocalTest()) return true;
  if (isInstalledWebApp()) return false;
  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    const host = String(window.location.hostname || '').toLowerCase();
    if (host === 'localhost' || host === '127.0.0.1') return false;
  }
  if (!isMobileWeb()) return false;
  return true;
}

export function webAppInstallPageUrl(): string {
  if (typeof window === 'undefined') return '/';
  return `${window.location.origin}${window.location.pathname || '/'}`;
}

export function pickDownloadsForMobileWeb(downloads: PublicHomepageLink[]): {
  nativePrimary: PublicHomepageLink | null;
  nativeSecondary: PublicHomepageLink | null;
} {
  if (isIosMobileWeb()) {
    const nativePrimary =
      downloads.find((d) => /app store/i.test(d.label)) ??
      downloads.find((d) => /ios/i.test(d.label)) ??
      null;
    return { nativePrimary, nativeSecondary: null };
  }
  if (isAndroidMobileWeb()) {
    const nativePrimary =
      downloads.find((d) => /google play/i.test(d.label)) ??
      downloads.find((d) => /play store/i.test(d.label)) ??
      null;
    const nativeSecondary = downloads.find((d) => /apk/i.test(d.label)) ?? null;
    return { nativePrimary, nativeSecondary };
  }
  const nativePrimary = downloads.find((d) => !/web/i.test(d.label) && d.url && d.url !== '#') ?? null;
  return { nativePrimary, nativeSecondary: null };
}

type DeferredInstall = { prompt: () => Promise<void>; userChoice?: Promise<{ outcome: string }> };

export async function promptInstallWebApp(): Promise<'installed' | 'dismissed' | 'manual'> {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return 'manual';
  const deferred = (window as unknown as { __circleDeferredInstall?: DeferredInstall }).__circleDeferredInstall;
  if (!deferred || typeof deferred.prompt !== 'function') return 'manual';
  try {
    await deferred.prompt();
    if (deferred.userChoice) {
      const choice = await deferred.userChoice;
      return choice.outcome === 'accepted' ? 'installed' : 'dismissed';
    }
    return 'installed';
  } catch {
    return 'manual';
  }
}

captureInstallGateTestFlagFromUrl();
