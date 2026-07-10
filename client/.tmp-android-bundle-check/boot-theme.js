/**
 * Runs before paint: match static boot splash to saved theme or OS preference.
 * Keep in sync with client/lib/themePref.js (circle_theme_v1).
 */
(function applyBootTheme() {
  var THEME_KEY = 'circle_theme_v1';
  var stored = null;
  try {
    stored = localStorage.getItem(THEME_KEY);
  } catch (_) {
    /* private mode */
  }
  var prefersDark = false;
  try {
    prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
  } catch (_) {
    /* ignore */
  }
  var dark = stored === 'dark' || (stored !== 'light' && prefersDark);
  var mode = dark ? 'dark' : 'light';
  var root = document.documentElement;
  root.setAttribute('data-boot-theme', mode);
  root.style.colorScheme = mode;
  var meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute('content', dark ? '#0a0a0c' : '#ffffff');
})();
