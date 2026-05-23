import { FadeIn, FadeInDown, FadeInUp, FadeOut, FadeOutDown, ZoomIn } from 'react-native-reanimated';

import { androidFabricReanimatedSafe } from '../webVisualSafe';
import {
  motionEaseOut,
  motionEaseStandard,
  motionMs,
  motionSpringCard,
  motionSpringSelection,
  motionSpringSnap,
} from '../appMotion';

/** Telegram / Discord-adjacent springs — soft, fast settle, no rubber-band. */
export const premiumSpring = {
  snap: motionSpringSnap,
  selection: motionSpringSelection,
  card: motionSpringCard,
  /** Modal / sheet settle */
  sheet: { damping: 24, stiffness: 320, mass: 0.85 } as const,
  /** Message swipe release */
  gesture: { damping: 20, stiffness: 300, mass: 0.75 } as const,
  /** Gentle page / phase */
  cinematic: { damping: 26, stiffness: 210, mass: 0.9 } as const,
} as const;

export const premiumMs = {
  ...motionMs,
  screen: 340,
  modal: 300,
  message: 220,
  micro: 120,
} as const;

export const premiumEase = {
  out: motionEaseOut,
  standard: motionEaseStandard,
} as const;

const fabricSafe = androidFabricReanimatedSafe();

/** Reanimated layout enters — use on screens, modals, toasts. */
export const premiumEnter = fabricSafe
  ? ({
      fade: undefined,
      fadeUp: undefined,
      fadeDown: undefined,
      zoomSoft: undefined,
    } as const)
  : ({
      fade: FadeIn.duration(premiumMs.message).easing(premiumEase.out),
      fadeUp: FadeInUp.duration(premiumMs.screen).springify().damping(26).stiffness(210),
      fadeDown: FadeInDown.duration(premiumMs.modal).springify().damping(24).stiffness(240),
      zoomSoft: ZoomIn.duration(premiumMs.modal).springify().damping(22).stiffness(260),
    } as const);

export const premiumExit = fabricSafe
  ? ({
      fade: undefined,
      fadeDown: undefined,
    } as const)
  : ({
      fade: FadeOut.duration(premiumMs.exit).easing(premiumEase.out),
      fadeDown: FadeOutDown.duration(premiumMs.exit).easing(premiumEase.out),
    } as const);
