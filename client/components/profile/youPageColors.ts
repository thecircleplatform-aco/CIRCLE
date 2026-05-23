/** You / Explore people chrome — light mode canvas. */
export function youPageBackground(mode: 'light' | 'dark'): string {
  return mode === 'dark' ? '#020617' : '#ffffff';
}

/** Explore tab + People lists (same white canvas as You). */
export function explorePageBackground(mode: 'light' | 'dark'): string {
  return youPageBackground(mode);
}

/** Settings hub + all settings sub-pages. */
export function settingsPageBackground(mode: 'light' | 'dark'): string {
  return youPageBackground(mode);
}

/** Content below profile header (status body, media grid) — not applied to cover/card. */
export const YOU_PAGE_CONTENT_INSET = 12;
