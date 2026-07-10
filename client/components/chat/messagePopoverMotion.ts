import { Easing, type SharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { motionEaseOut } from '../../lib/appMotion';

export const MESSAGE_POPOVER_MOTION_MS = 140;

const squeezeIn = Easing.out(Easing.cubic);
const squeezeOut = Easing.in(Easing.cubic);

/** Pop open: slight overshoot then settle. */
export function animateMessagePopoverOpen(
  opacity: SharedValue<number>,
  scale: SharedValue<number>,
  scaleY: SharedValue<number>
) {
  opacity.value = 0;
  scale.value = 0.9;
  scaleY.value = 0.94;
  opacity.value = withTiming(1, { duration: MESSAGE_POPOVER_MOTION_MS, easing: squeezeIn });
  scale.value = withSequence(
    withTiming(1.03, { duration: 90, easing: squeezeIn }),
    withTiming(1, { duration: 60, easing: motionEaseOut })
  );
  scaleY.value = withTiming(1, { duration: MESSAGE_POPOVER_MOTION_MS, easing: squeezeIn });
}

/** Squeeze shut + fade. */
export function animateMessagePopoverClose(
  opacity: SharedValue<number>,
  scale: SharedValue<number>,
  scaleY: SharedValue<number>
) {
  const duration = MESSAGE_POPOVER_MOTION_MS;
  const easing = squeezeOut;
  opacity.value = withTiming(0, { duration, easing });
  scaleY.value = withTiming(0.82, { duration, easing });
  scale.value = withTiming(0.88, { duration, easing });
}
