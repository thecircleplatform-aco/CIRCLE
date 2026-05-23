import { Platform, StyleSheet } from 'react-native';
import type { ShellTheme } from '../shellTheme';
import { preferGpuSafeChrome, webOnlyBoxShadow } from '../webVisualSafe';

/** 4/8 spacing grid for profile & premium surfaces. */
export const profileSpace = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
} as const;

export const profileRadius = {
  sm: 10,
  md: 14,
  lg: 18,
  pill: 999,
} as const;

export function premiumSurfaceStyle(theme: ShellTheme, opts?: { glow?: boolean }) {
  const gpuSafe = preferGpuSafeChrome();
  const glow = opts?.glow && theme.mode === 'dark';
  return {
    backgroundColor: theme.mode === 'dark' ? 'rgba(15, 23, 42, 0.72)' : theme.surface,
    borderColor: glow ? `${theme.accent}44` : theme.borderSubtle,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: profileRadius.md,
    ...(gpuSafe
      ? {}
      : Platform.select({
          web: webOnlyBoxShadow(
            theme.mode === 'dark'
              ? '0 4px 24px rgba(2,6,23,0.38), 0 0 20px rgba(56,189,248,0.08)'
              : '0 2px 12px rgba(15, 23, 42, 0.08)'
          ),
          ios: {
            shadowColor: '#0f172a',
            shadowOffset: { width: 0, height: 2 },
            shadowOpacity: 0.1,
            shadowRadius: 8,
          },
          default: { elevation: 3 },
        })),
  };
}

export const profileType = {
  kicker: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.85,
    textTransform: 'uppercase' as const,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '700' as const,
    letterSpacing: -0.1,
  },
  tileSub: {
    fontSize: 11,
    fontWeight: '600' as const,
    lineHeight: 14,
  },
  quickLabel: {
    fontSize: 11,
    fontWeight: '700' as const,
    letterSpacing: 0.1,
  },
};
