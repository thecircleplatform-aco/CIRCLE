import { Platform } from 'react-native';

/** WebView2 virtual host for CircleAdmin.exe */
export const CIRCLE_ADMIN_DESKTOP_HOST = 'circle-admin.local';

/** WebView2 virtual host for CircleAdminSecure.exe */
export const CIRCLE_ADMIN_SECURE_DESKTOP_HOST = 'circle-admin-secure.local';

export type AdminRuntimeHost = 'circle-admin' | 'circle-admin-secure' | null;

/** Detect admin desktop shell from page hostname (works when Metro env flags are stripped in bundles). */
export function getAdminRuntimeHost(): AdminRuntimeHost {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const h = String(window.location.hostname || '').toLowerCase();
  if (h === CIRCLE_ADMIN_DESKTOP_HOST) return 'circle-admin';
  if (h === CIRCLE_ADMIN_SECURE_DESKTOP_HOST) return 'circle-admin-secure';
  return null;
}

export function isAdminRuntimeDesktopHost(): boolean {
  return getAdminRuntimeHost() === 'circle-admin';
}

export function isAdminSecureRuntimeDesktopHost(): boolean {
  return getAdminRuntimeHost() === 'circle-admin-secure';
}
