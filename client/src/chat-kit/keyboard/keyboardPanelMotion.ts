import {
  motionEaseInOut,
  motionEaseOut,
  motionEaseStandard,
  motionMs,
  motionSpringSelection,
  motionSpringSnap,
} from '@/lib/appMotion';

/** Panel mount / unmount (matches app shell timing). */
export const KEYBOARD_PANEL_ENTER_MS = motionMs.enter;
export const KEYBOARD_PANEL_EXIT_MS = motionMs.exit;

export const keyboardPanelEaseOut = motionEaseOut;
export const keyboardPanelEaseIn = motionEaseInOut;
export const keyboardPanelEaseStandard = motionEaseStandard;

/** iOS-style keyboard sheet — soft settle, no bounce. */
export const keyboardPanelSpring = {
  damping: 26,
  stiffness: 300,
  mass: 0.88,
} as const;

/** Drag release / height snap. */
export const keyboardPanelDragSpring = motionSpringSnap;

/** Capsule tab pill glide. */
export const keyboardCapsuleSpring = motionSpringSelection;

/** Subtle slide distance (large jumps feel cheap on short durations). */
export const KEYBOARD_PANEL_SLIDE_PX = 36;

/** Spring settle — slightly longer than timing exit for focus handoff. */
export const KEYBOARD_PANEL_SPRING_SETTLE_MS = 340;
export const KEYBOARD_TAB_EXIT_MS = 160;
