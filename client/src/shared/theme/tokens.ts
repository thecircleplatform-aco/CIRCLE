/**
 * Spatial scale + motion durations for newer UI (splash, notes, design-system).
 * Semantic colors: use `getShellTheme` / `useShellTheme` from `lib/shellTheme.ts`.
 */
export {
  SCREEN_PAD_H,
  SETTINGS_CARD_RADIUS,
  SHELL_FLOATING_NAV_BODY_H,
  SHELL_FLOATING_NAV_LIST_GAP,
  YOU_TAB_FOOTER_BODY_H,
  shellScrollPaddingBottom,
  shellScrollChromeForViewport,
} from '../../../lib/shellLayout';
export type { ShellScrollChrome } from '../../../lib/shellLayout';

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  '4xl': 48,
};

export const radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  '2xl': 24,
  '3xl': 32,
  full: 999,
};

export const zIndex = {
  base: 0,
  dropdown: 1000,
  sticky: 1020,
  fixed: 1030,
  modalBackdrop: 1040,
  modal: 1050,
  popover: 1060,
  tooltip: 1070,
  fab: 80,
  overlay: 120,
  fullscreenEditor: 200,
};

export const shadow = {
  sm: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 2,
  },
  md: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.08,
    shadowRadius: 4,
    elevation: 4,
  },
  lg: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 8,
  },
  xl: {
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.15,
    shadowRadius: 16,
    elevation: 12,
  },
  glow: {
    shadowColor: '#229ED9',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.4,
    shadowRadius: 20,
    elevation: 15,
  },
};

export const blur = {
  sm: 4,
  md: 8,
  lg: 12,
  xl: 16,
};

export const animation = {
  fast: 150,
  normal: 300,
  slow: 500,
  slower: 700,
};

/** Circle brand + premium web splash (calm blue, no neon). */
export const brand = {
  blue: '#229ED9',
  blueSoft: 'rgba(34, 158, 217, 0.35)',
  blueGlow: 'rgba(34, 158, 217, 0.55)',
  white: '#f8fafc',
  splashTop: '#0a0a0c',
  splashMid: '#121214',
  splashBottom: '#1a1a1e',
  splashText: '#e2e8f0',
  splashMuted: '#94a3b8',
};

export const typography = {
  // Font sizes
  fontSize: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 30,
    '4xl': 36,
    '5xl': 48,
  },
  // Font weights
  fontWeight: {
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    extrabold: '800' as const,
  },
  // Line heights
  lineHeight: {
    tight: 1.2,
    normal: 1.5,
    relaxed: 1.75,
  },
  // Letter spacing
  letterSpacing: {
    tighter: -0.5,
    tight: -0.25,
    normal: 0,
    wide: 0.25,
    wider: 0.5,
    widest: 1,
  },
};
