/**
 * Tighter, consistent layout radii across the app.
 * Pills: use 999. Circles: use width/2, not these tokens.
 */
export const SHELL_RADIUS = {
  /** Cards, modals, hero actions, main surfaces (was often 14–22) */
  lg: 10,
  /** Rows, menus, fields, list chrome (was often 10–14) */
  md: 8,
  /** Small chips, compact (was often 6–10) */
  sm: 6,
} as const;
