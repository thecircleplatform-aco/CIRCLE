import { Platform, type ViewStyle } from 'react-native';

export type IosShadowInput = {
  shadowColor: string;
  shadowOffset?: { width: number; height: number };
  shadowOpacity: number;
  shadowRadius: number;
};

function rgbaFromHex(color: string, opacity: number): string | null {
  const c = color.trim();
  if (!c.startsWith('#')) return null;
  let h = c.slice(1);
  if (h.length === 3) {
    h = h
      .split('')
      .map((ch) => ch + ch)
      .join('');
  }
  if (h.length === 6) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    if ([r, g, b].some((n) => Number.isNaN(n))) return null;
    return `rgba(${r},${g},${b},${opacity})`;
  }
  if (h.length === 8) {
    const r = parseInt(h.slice(0, 2), 16);
    const g = parseInt(h.slice(2, 4), 16);
    const b = parseInt(h.slice(4, 6), 16);
    const aByte = parseInt(h.slice(6, 8), 16);
    if ([r, g, b, aByte].some((n) => Number.isNaN(n))) return null;
    return `rgba(${r},${g},${b},${(aByte / 255) * opacity})`;
  }
  return null;
}

/** Combine RN `shadowColor` + `shadowOpacity` into a single CSS color for `boxShadow`. */
export function colorForBoxShadow(shadowColor: string, shadowOpacity: number): string {
  const trimmed = shadowColor.trim();
  const m = trimmed.match(
    /^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)$/i
  );
  if (m) {
    const r = Number(m[1]);
    const g = Number(m[2]);
    const b = Number(m[3]);
    const baseA = m[4] != null ? Number(m[4]) : 1;
    return `rgba(${r},${g},${b},${baseA * shadowOpacity})`;
  }
  const fromHex = rgbaFromHex(trimmed, shadowOpacity);
  if (fromHex) return fromHex;
  return trimmed;
}

/** RN-web: use `boxShadow` instead of deprecated `shadow*` style keys. Native: keep iOS-style shadows. */
export function resolveShadow(s: IosShadowInput): ViewStyle {
  if (Platform.OS !== 'web') {
    return {
      shadowColor: s.shadowColor,
      shadowOffset: s.shadowOffset ?? { width: 0, height: 0 },
      shadowOpacity: s.shadowOpacity,
      shadowRadius: s.shadowRadius,
    };
  }
  if (s.shadowOpacity <= 0) {
    return { boxShadow: 'none' };
  }
  const ox = s.shadowOffset?.width ?? 0;
  const oy = s.shadowOffset?.height ?? 0;
  const r = Math.max(0, s.shadowRadius);
  const color = colorForBoxShadow(s.shadowColor, s.shadowOpacity);
  return { boxShadow: `${ox}px ${oy}px ${r}px 0 ${color}` };
}
