import { Platform } from 'react-native';

/** Prefer smooth anchor / programmatic scroll on web. */
export function applyWebSmoothScroll(): void {
  if (Platform.OS !== 'web' || typeof document === 'undefined') return;
  const root = document.documentElement;
  if (!root) return;
  root.style.scrollBehavior = 'smooth';
  if (document.body) document.body.style.scrollBehavior = 'smooth';
}
