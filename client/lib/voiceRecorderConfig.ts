/** Product limits & UX tuning for Circle voice messages */
export const VOICE_MAX_DURATION_MS = 60_000;
export const VOICE_WARN_REMAINING_MS = 5_000; // warn in last 5s (from 55s)
export const VOICE_MIN_SEND_MS = 450;
/** Finger down at least this long before release counts as "hold" (vs tap-to-hands-free). */
export const VOICE_HOLD_COMMIT_MS = 360;

export type HoldReleaseBehavior = 'send' | 'review';
