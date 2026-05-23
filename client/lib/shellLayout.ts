import { Platform } from 'react-native';
import type { Edge } from 'react-native-safe-area-context';

/** AppShell already applies the top safe area; settings routes must not pad top again. */
export const SETTINGS_SCREEN_SAFE_EDGES: Edge[] = ['left', 'right'];
export const SETTINGS_SCREEN_SAFE_EDGES_BOTTOM: Edge[] = ['left', 'right', 'bottom'];

/** Docked bottom nav body height (icons only, excluding safe area). */
export const SHELL_FLOATING_NAV_BODY_H = 52;

/** Android 3-button nav when safe-area bottom is 0. */
export const ANDROID_NAV_BAR_FALLBACK_INSET = 48;

/** Legacy: docked nav sits flush on the bottom edge (no floating gap). */
export const SHELL_FLOATING_NAV_BOTTOM_GAP = 0;

/**
 * Bottom inset for chrome above the system navigation bar.
 * Android often reports 0 even with on-screen buttons.
 */
export function shellSafeBottomInset(safeBottom: number): number {
  const safe = Math.max(0, safeBottom);
  if (Platform.OS !== 'android') return safe;
  if (safe >= 16) return safe;
  return ANDROID_NAV_BAR_FALLBACK_INSET;
}

/** Bottom offset for FABs / corner actions above the floating nav pill. */
export function shellFloatingNavClearance(safeBottom: number): number {
  return (
    SHELL_FLOATING_NAV_BOTTOM_GAP + SHELL_FLOATING_NAV_BODY_H + 14 + shellSafeBottomInset(safeBottom)
  );
}

/** Extra gap between list content and docked bottom nav. */
export const SHELL_FLOATING_NAV_LIST_GAP = 12;

/** You tab footer body height (excluding safe area). */
export const YOU_TAB_FOOTER_BODY_H = 62;

/** Profile You shell footer body height (icons only, excluding safe area). */
export const PROFILE_YOU_FOOTER_BODY_H = 52;

/** Horizontal padding for settings/list screens. */
export const SCREEN_PAD_H = 16;

/** Standard settings card corner radius. */
export const SETTINGS_CARD_RADIUS = 12;

export type ShellScrollChrome = 'floatingNav' | 'youFooter' | 'profileYouFooter' | 'none';

/**
 * Bottom inset for tab scroll views so content clears floating chrome + safe area.
 */
export function shellScrollPaddingBottom(
  chrome: ShellScrollChrome,
  safeBottom: number,
  extra = 0
): number {
  const safe = shellSafeBottomInset(safeBottom);
  switch (chrome) {
    case 'floatingNav':
      return (
        SHELL_FLOATING_NAV_BOTTOM_GAP +
        SHELL_FLOATING_NAV_BODY_H +
        SHELL_FLOATING_NAV_LIST_GAP +
        safe +
        extra
      );
    case 'youFooter':
      return YOU_TAB_FOOTER_BODY_H + 26 + safe + extra;
    case 'profileYouFooter':
      return PROFILE_YOU_FOOTER_BODY_H + 12 + safe + extra;
    case 'none':
    default:
      return safe + extra;
  }
}

/** Web desktop sidebar: no floating nav overlap. */
export function shellScrollChromeForViewport(
  chrome: ShellScrollChrome,
  opts?: { desktopSidebar?: boolean; web?: boolean }
): ShellScrollChrome {
  if (opts?.desktopSidebar) return 'none';
  if (opts?.web && Platform.OS === 'web' && opts.desktopSidebar) return 'none';
  return chrome;
}
