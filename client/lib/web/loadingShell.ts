import { Platform } from 'react-native';

/** Sync HTML pre-React splash status line (from pwa-postbuild / web/index.html). */
export function setWebLoadingShellStatus(text: string) {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const el = document.getElementById('circle-web-boot-status');
  if (el) el.textContent = text;
}

export function dismissWebStaticBootSplash() {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const el = document.getElementById('circle-web-boot-splash');
  if (!el) return;
  el.style.pointerEvents = 'none';
  el.style.opacity = '0';
  window.setTimeout(() => {
    try {
      el.remove();
    } catch {
      /* ignore */
    }
  }, typeof __DEV__ !== 'undefined' && __DEV__ ? 0 : 260);
}
