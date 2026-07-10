import Constants from 'expo-constants';
import { Platform, type ScrollViewProps } from 'react-native';

/** True when running inside the stock Expo Go app (not a custom dev/production build). */
export function isExpoGo(): boolean {
  return Constants.appOwnership === 'expo';
}

/**
 * When true, use plain `View` instead of Reanimated layout on Android (Fabric / GPU-safe).
 * Required for Expo Go; also used on native Android dev/release builds.
 */
export function androidFabricReanimatedSafe(): boolean {
  if (Platform.OS !== 'android') return false;
  return true;
}

/** Phone / touch browsers (PWA, Chrome Android, in-app webviews). */
export function isMobileWeb(): boolean {
  if (Platform.OS !== 'web') return false;
  if (typeof navigator === 'undefined') return false;
  if (/Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(navigator.userAgent)) {
    return true;
  }
  try {
    return window.matchMedia('(max-width: 900px) and (pointer: coarse)').matches;
  } catch {
    return false;
  }
}

export function isNativeAndroid(): boolean {
  return Platform.OS === 'android';
}

export function isNativeIOS(): boolean {
  return Platform.OS === 'ios';
}

/** @deprecated Use isMobileWeb */
export const isAndroidWeb = isMobileWeb;

export function supportsWebBackdropBlur(): boolean {
  return Platform.OS === 'web' && !isMobileWeb();
}

export function webBackdropBlurCss(blurPx = 16): Record<string, string> {
  if (!supportsWebBackdropBlur()) return {};
  const v = `blur(${blurPx}px)`;
  return { backdropFilter: v, WebkitBackdropFilter: v };
}

/** Mobile web: skip backdrop-filter (use webBackdropBlurCss / solid fills instead). */
export function mobileWebDisableBackdropBlur(): boolean {
  return isMobileWeb();
}

/** Web app + native Android: avoid nested horizontal scroll inside vertical feeds. */
export function mobileWebDisableNestedHScroll(): boolean {
  return Platform.OS === 'web' || isNativeAndroid();
}

/** Web app + native Android: skip animated CSS gradient selection pills. */
export function mobileWebDisableGradientPill(): boolean {
  return Platform.OS === 'web' || nativeAndroidGpuSafe();
}

/** Native Android: prefer flat chrome (no colored shadows, fewer compositor layers). */
export function nativeAndroidGpuSafe(): boolean {
  return Platform.OS === 'android';
}

/** Native Android: static Noto PNG in chat timeline — animated GIFs are GPU-heavy in long lists. */
export function preferStaticNotoEmojiInChat(): boolean {
  return Platform.OS === 'android';
}

/**
 * Skips chip enter animations and animated section titles on web + Android (compositor-safe).
 * Horizontal rail auto-scroll is handled separately and stays enabled when requested.
 */
export function preferSimpleExploreMotion(): boolean {
  return preferGpuSafeChrome();
}

/** Strip shadows/blur/screen fades on web app and native Android. */
export function preferGpuSafeChrome(): boolean {
  return Platform.OS === 'web' || nativeAndroidGpuSafe();
}

/** Sticky headers, scroll-linked Reanimated, CSS gradients — tear on web app + native Android. */
export function mobileWebCompositorSafe(): boolean {
  return Platform.OS === 'web' || nativeAndroidGpuSafe();
}

/** Vertical ScrollViews: clip off-screen rows on native (big lists on Android). */
export function feedScrollRemoveClippedSubviews(): boolean {
  return Platform.OS === 'ios' || Platform.OS === 'android';
}

/** Reanimated screen enter fades tear scroll layers on mobile web. */
export function preferStaticScreenEnter(): boolean {
  return preferGpuSafeChrome();
}

/** Skip CSS box-shadow on mobile web (common scroll/compositor corruption). */
export function webOnlyBoxShadow(css: string): Record<string, string> {
  if (Platform.OS !== 'web' || isMobileWeb()) return {};
  return { boxShadow: css };
}

/** Contain scroll repaints on web app (avoids bleed between compositor layers). */
export function mobileWebScrollContain(): Record<string, string> {
  if (Platform.OS !== 'web') return {};
  return {
    overscrollBehavior: 'contain',
    WebkitOverflowScrolling: 'touch',
  };
}

type HorizontalRailScrollProps = Pick<
  ScrollViewProps,
  'nestedScrollEnabled' | 'removeClippedSubviews' | 'scrollEventThrottle'
>;

/** Shared props for horizontal chip rails (Explore, Discover). */
export function horizontalRailScrollProps(): HorizontalRailScrollProps & {
  dataSet?: { scrollRail: string };
} {
  const props: HorizontalRailScrollProps & { dataSet?: { scrollRail: string } } = {
    // Native: allow nested horizontal rails (Explore circles/people chips + auto-scroll).
    nestedScrollEnabled: Platform.OS === 'ios' || Platform.OS === 'android',
    scrollEventThrottle: 16,
  };
  // Nested horizontal rails inside vertical ScrollViews corrupt the framebuffer on web + Android when clipped.
  if (Platform.OS === 'web' || isNativeAndroid()) {
    props.removeClippedSubviews = false;
  }
  if (Platform.OS === 'web') {
    props.dataSet = { scrollRail: 'true' };
  }
  return props;
}
