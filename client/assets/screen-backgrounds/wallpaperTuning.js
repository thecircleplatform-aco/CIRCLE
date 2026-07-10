/**
 * Wallpaper tuning (chat doodle layer).
 * Lower = softer / more transparent doodles; higher = bolder.
 */
export const DOODLE_PRIMARY_OPACITY = 0.055;

/** Dark wallpaper needs slightly stronger doodle ink to read on deep gradients. */
export const DOODLE_DARK_OPACITY_SCALE = 1.35;

/** Second pass, sub‑pixel offset — keep low so lines don’t look heavy. */
export const INK_ECHO_OPACITY = 0;

export const INK_ECHO_NUDGE = 0.35;
