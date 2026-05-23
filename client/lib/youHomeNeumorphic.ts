import { Platform, type ViewStyle } from 'react-native';
import type { ShellTheme } from './shellTheme';
import { isMobileWeb, webOnlyBoxShadow } from './webVisualSafe';

/** Card fill + hairline border for You home tiles / stats / mood. */
export function youHomeCardSurface(theme: ShellTheme): ViewStyle {
  if (theme.mode === 'dark') {
    return {
      backgroundColor: 'rgba(15, 23, 42, 0.88)',
      borderColor: 'rgba(148, 163, 184, 0.18)',
    };
  }
  return {
    backgroundColor: '#ffffff',
    borderColor: 'rgba(15, 23, 42, 0.065)',
  };
}

/**
 * Soft diffuse elevation (light) vs deeper lift (dark).
 * Desktop web: layered box-shadow. Native: shadowColor/elevation. Mobile web: border-only fallback (no heavy shadow).
 */
export function youHomeCardElevation(theme: ShellTheme): ViewStyle[] {
  if (theme.mode === 'dark') {
    const out: ViewStyle[] = [webOnlyBoxShadow('0 4px 22px rgba(2, 6, 23, 0.42)')];
    if (Platform.OS === 'ios') {
      out.push({
        shadowColor: '#020617',
        shadowOpacity: 0.34,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 6 },
      });
    } else if (Platform.OS === 'android') {
      out.push({ elevation: 6 });
    }
    return out;
  }

  const out: ViewStyle[] = [];
  if (Platform.OS === 'web' && !isMobileWeb()) {
    out.push(
      webOnlyBoxShadow(
        '0 8px 30px rgba(15, 23, 42, 0.055), 0 2px 10px rgba(15, 23, 42, 0.032)'
      )
    );
  } else if (Platform.OS === 'ios') {
    out.push({
      shadowColor: '#0f172a',
      shadowOpacity: 0.085,
      shadowRadius: 18,
      shadowOffset: { width: 0, height: 8 },
    });
  } else if (Platform.OS === 'android') {
    out.push({ elevation: 5 });
  }
  return out;
}
