import { Easing as EasingNative } from 'react-native';
import { Easing } from 'react-native-reanimated';

/**
 * Shared motion tokens so UI feels consistent (one “product” curve family).
 * Reanimated: use `motionEase*` + `withTiming` / `withSpring`.
 * Legacy RN `Animated`: use `motionEaseNative*` where noted.
 */

/** Primary ease-out for enters and reveals. */
export const motionEaseOut = Easing.out(Easing.cubic);
export const motionEaseInOut = Easing.inOut(Easing.cubic);
/** Standard UI curve (Material / system-adjacent). */
export const motionEaseStandard = Easing.bezier(0.4, 0, 0.2, 1);

/** Same easing curve for `react-native` `Animated.timing` (composer sheets, etc.). */
export const motionEaseNativeOut = EasingNative.out(EasingNative.cubic);

export const motionMs = {
  /** Auth cards, tab fades */
  enter: 280,
  exit: 200,
  /** Nav label, small opacity */
  micro: 150,
  /** Legacy sheet slide */
  sheet: 240,
} as const;

/** Tab hub selection, pills */
export const motionSpringSelection = { damping: 16, stiffness: 180 } as const;
/** Swipe row / gesture snap-back */
export const motionSpringSnap = { damping: 17, stiffness: 260 } as const;
/** Auth card lift */
export const motionSpringCard = { damping: 20, stiffness: 220 } as const;
