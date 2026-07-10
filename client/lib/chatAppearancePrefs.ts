import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = '@circle/chatAppearance/v1';

export type ChatAppearancePrefs = {
  /** Multiplier on default 15px bubble body (0.88–1.12). */
  textScale: number;
  /** Doodle wallpaper strength 0–1 (maps to pattern opacity). */
  wallpaperStrength: number;
  /** Bubble corner radius 18–24. */
  bubbleRadius: number;
};

export const DEFAULT_CHAT_APPEARANCE: ChatAppearancePrefs = {
  textScale: 1,
  wallpaperStrength: 0.28,
  bubbleRadius: 23,
};

function clamp(n: number, min: number, max: number) {
  return Math.min(max, Math.max(min, n));
}

function normalize(raw: unknown): ChatAppearancePrefs {
  if (!raw || typeof raw !== 'object') return { ...DEFAULT_CHAT_APPEARANCE };
  const o = raw as Record<string, unknown>;
  return {
    textScale: clamp(Number(o.textScale) || 1, 0.88, 1.12),
    wallpaperStrength: clamp(Number(o.wallpaperStrength) || 0.28, 0, 1),
    bubbleRadius: clamp(Number(o.bubbleRadius) || 23, 18, 24),
  };
}

export async function loadChatAppearancePrefs(): Promise<ChatAppearancePrefs> {
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_CHAT_APPEARANCE };
    return normalize(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_CHAT_APPEARANCE };
  }
}

export async function saveChatAppearancePrefs(prefs: ChatAppearancePrefs): Promise<void> {
  const next = normalize(prefs);
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(next));
}

/** Maps wallpaperStrength (0–1) to SVG doodle opacity. */
export function doodleOpacityFromStrength(strength: number, darkMode = false): number {
  const t = clamp(strength, 0, 1);
  const base = 0.02 + t * 0.07;
  return darkMode ? base * 1.35 : base;
}

export function bubbleFontSizeFromScale(scale: number): number {
  return Math.round(16 * clamp(scale, 0.88, 1.12) * 10) / 10;
}

export function bubbleLineHeightFromScale(scale: number): number {
  const fs = bubbleFontSizeFromScale(scale);
  return Math.round(fs * (22 / 16) * 10) / 10;
}

type Listener = (prefs: ChatAppearancePrefs) => void;
const listeners = new Set<Listener>();
let cached: ChatAppearancePrefs | null = null;

export function subscribeChatAppearancePrefs(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function emit(prefs: ChatAppearancePrefs) {
  cached = prefs;
  listeners.forEach((fn) => fn(prefs));
}

export async function persistChatAppearancePrefs(prefs: ChatAppearancePrefs): Promise<ChatAppearancePrefs> {
  const next = normalize(prefs);
  await saveChatAppearancePrefs(next);
  emit(next);
  return next;
}

export function useChatAppearancePrefs(): {
  prefs: ChatAppearancePrefs;
  ready: boolean;
  setPrefs: (patch: Partial<ChatAppearancePrefs>) => Promise<void>;
  reload: () => Promise<void>;
} {
  const [prefs, setPrefsState] = useState<ChatAppearancePrefs>(DEFAULT_CHAT_APPEARANCE);
  const [ready, setReady] = useState(false);

  const reload = useCallback(async () => {
    const loaded = await loadChatAppearancePrefs();
    cached = loaded;
    setPrefsState(loaded);
    setReady(true);
  }, []);

  useEffect(() => {
    void reload();
    return subscribeChatAppearancePrefs(setPrefsState);
  }, [reload]);

  const setPrefs = useCallback(async (patch: Partial<ChatAppearancePrefs>) => {
    const base = cached ?? prefs;
    const next = normalize({ ...base, ...patch });
    const saved = await persistChatAppearancePrefs(next);
    setPrefsState(saved);
  }, [prefs]);

  return { prefs, ready, setPrefs, reload };
}
