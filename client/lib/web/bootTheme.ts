import { Platform } from 'react-native';

import { CIRCLE_BOOT_META_THEME } from '../circleBootTheme';
import type { ShellMode } from '../shellTheme';

const THEME_KEY = 'circle_theme_v1';

/** Resolve boot/splash mode from saved pref + system (web + native). */
export function resolveBootColorMode(
  themePref: 'system' | 'light' | 'dark',
  systemScheme: 'light' | 'dark' | null | undefined
): ShellMode {
  if (themePref === 'light' || themePref === 'dark') return themePref;
  return systemScheme === 'dark' ? 'dark' : 'light';
}

/** Keep the pre-React HTML shell aligned with in-app theme. */
export function syncWebBootTheme(mode: ShellMode) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-boot-theme', mode);
  root.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', CIRCLE_BOOT_META_THEME[mode]);
}

export function readWebThemePrefSync(): 'system' | 'light' | 'dark' {
  if (Platform.OS !== 'web' || typeof localStorage === 'undefined') return 'system';
  try {
    const v = localStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
  } catch {
    /* ignore */
  }
  return 'system';
}
