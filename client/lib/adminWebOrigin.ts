import { Platform } from 'react-native';

import {
  getAdminRuntimeHost,
  isAdminRuntimeDesktopHost,
  isAdminSecureRuntimeDesktopHost,
} from './adminRuntimeHost';

/** Any Circle Admin web entry (AdminApp or AdminSecureApp). */
export function isAdminWebApp(): boolean {
  return (
    process.env.EXPO_PUBLIC_ADMIN_APP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_APP === 'true' ||
    isAdminRuntimeDesktopHost()
  );
}

/** Circle Admin Secure web entry. */
export function isAdminSecureApp(): boolean {
  return (
    process.env.EXPO_PUBLIC_ADMIN_SECURE_APP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_SECURE_APP === 'true' ||
    isAdminSecureRuntimeDesktopHost()
  );
}

/** Circle Admin native desktop app (CircleAdmin.exe with bundled AdminApp). */
export function isAdminDesktopApp(): boolean {
  return (
    process.env.EXPO_PUBLIC_ADMIN_DESKTOP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_DESKTOP === 'true' ||
    isAdminRuntimeDesktopHost()
  );
}

/** Circle Admin Secure desktop (CircleAdminSecure.exe). */
export function isAdminSecureDesktopApp(): boolean {
  return (
    process.env.EXPO_PUBLIC_ADMIN_SECURE_DESKTOP === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_SECURE_DESKTOP === 'true' ||
    isAdminSecureRuntimeDesktopHost()
  );
}

/** Preview build: skip login / superadmin gate (dashboard shell only). */
export function isAdminSkipAuthPreview(): boolean {
  return (
    process.env.EXPO_PUBLIC_ADMIN_SKIP_AUTH === '1' ||
    process.env.EXPO_PUBLIC_ADMIN_SKIP_AUTH === 'true'
  );
}

/** Admin web bundle (AdminApp or AdminSecureApp) — not consumer Circle. */
export function isAdminWebBundle(): boolean {
  return isAdminWebApp() || isAdminSecureApp();
}

/** Main Circle consumer web app (Expo web on port 8005 in local dev). */
export function getMainConsumerWebOrigin(): string {
  if (getAdminRuntimeHost()) return '';
  const raw = process.env.EXPO_PUBLIC_CIRCLE_WEB_APP_ORIGIN?.trim();
  if (raw) return raw.replace(/\/+$/, '');
  if (typeof __DEV__ !== 'undefined' && __DEV__) return 'http://localhost:8005';
  if (typeof window !== 'undefined' && window.location?.origin) return window.location.origin;
  return '';
}

/** Standalone admin web app origin (Expo web on port 5175 in local dev). */
export function getAdminWebOrigin(): string {
  const runtime = getAdminRuntimeHost();
  if (runtime && typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin.replace(/\/+$/, '');
  }
  const raw = process.env.EXPO_PUBLIC_ADMIN_WEB_URL?.trim();
  if (raw) return raw.replace(/\/+$/, '');
  if (typeof __DEV__ !== 'undefined' && __DEV__) return 'http://localhost:5175';
  return '';
}

export function buildAdminWebUrl(pathname = '/admin'): string {
  const origin = getAdminWebOrigin();
  if (!origin) return pathname;
  const path = pathname.startsWith('/') ? pathname : `/${pathname}`;
  return `${origin}${path}`;
}

/** Main Circle app → dedicated admin app (web only). Never redirect from an admin shell. */
export function redirectToAdminWeb(pathname?: string) {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return false;
  if (getAdminRuntimeHost()) return false;
  const origin = getAdminWebOrigin();
  if (!origin) return false;
  const path = pathname || window.location.pathname || '/admin';
  const search = window.location.search || '';
  window.location.replace(`${origin}${path}${search}`);
  return true;
}
