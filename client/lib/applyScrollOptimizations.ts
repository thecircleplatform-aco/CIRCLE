import { FlatList, Platform, ScrollView, SectionList } from 'react-native';

/**
 * Applies gentler scroll defaults app-wide (lists + scroll views) without
 * touching every screen. Safe to call once at startup.
 */
export function applyScrollOptimizations(): void {
  const base = {
    keyboardShouldPersistTaps: 'handled' as const,
    scrollEventThrottle: 16,
    ...(Platform.OS === 'ios' ? { decelerationRate: 'normal' as const } : {}),
  };

  const SV = ScrollView as typeof ScrollView & {
    defaultProps?: Record<string, unknown>;
  };
  const FL = FlatList as typeof FlatList & { defaultProps?: Record<string, unknown> };
  const SL = SectionList as typeof SectionList & { defaultProps?: Record<string, unknown> };

  SV.defaultProps = { ...SV.defaultProps, ...base };
  FL.defaultProps = { ...FL.defaultProps, ...base };
  SL.defaultProps = { ...SL.defaultProps, ...base };
}
