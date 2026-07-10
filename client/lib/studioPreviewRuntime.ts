import { Platform } from 'react-native';
import type { ShellMode, ShellTheme } from './shellTheme';
import { getShellTheme } from './shellTheme';

export type StudioComponentDef = {
  id?: string;
  section?: string;
  name?: string;
  styles?: Record<string, string | number>;
  strings?: Record<string, string>;
  props?: Record<string, unknown>;
  previewRoute?: string;
};

export type StudioPreviewOverlay = {
  rev: string;
  updatedAt: number;
  theme?: Record<string, string> | null;
  strings?: Record<string, string> | null;
  layouts?: Record<string, unknown>;
  components?: Record<string, StudioComponentDef>;
  circle?: {
    schema?: unknown;
    modules?: unknown[];
    screens?: unknown[];
    workflows?: unknown[];
  };
};

let overlay: StudioPreviewOverlay | null = null;
let stringOverrides: Record<string, string> = {};
const listeners = new Set<() => void>();

export function isStudioPreview(): boolean {
  return (
    Platform.OS === 'web' &&
    (process.env.EXPO_PUBLIC_STUDIO_PREVIEW === '1' ||
      process.env.EXPO_PUBLIC_STUDIO_PREVIEW === 'true' ||
      (typeof window !== 'undefined' && Boolean((window as unknown as { __CIRCLE_STUDIO_PREVIEW__?: boolean }).__CIRCLE_STUDIO_PREVIEW__)))
  );
}

export function getStudioPreviewDevice(): 'phone' | 'tablet' | 'desktop' | null {
  if (!isStudioPreview() || typeof window === 'undefined') return null;
  const d = (window as unknown as { __CIRCLE_STUDIO_DEVICE__?: { device?: string } }).__CIRCLE_STUDIO_DEVICE__;
  const device = d?.device;
  if (device === 'phone' || device === 'tablet' || device === 'desktop') return device;
  return null;
}

export function isStudioPreviewMobileFrame(): boolean {
  const device = getStudioPreviewDevice();
  return device === 'phone' || device === 'tablet';
}

export function getStudioPreviewOverlay(): StudioPreviewOverlay | null {
  return overlay;
}

export function getStudioStringOverride(key: string): string | undefined {
  return stringOverrides[key];
}

export function subscribeStudioPreview(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify() {
  listeners.forEach((fn) => {
    try {
      fn();
    } catch {
      /* ignore */
    }
  });
}

function mapThemeTokens(mode: ShellMode, tokens?: Record<string, string> | null): Partial<ShellTheme> | null {
  if (!tokens) return null;
  const patch: Partial<ShellTheme> = {};
  const assign = (key: keyof ShellTheme, tokenKey: string) => {
    const v = tokens[tokenKey];
    if (typeof v === 'string' && v) (patch as Record<string, string>)[key as string] = v;
  };

  assign('bg', 'bg');
  assign('surface', 'surface');
  assign('surface2', 'surface2');
  assign('elevated', 'elevated');
  assign('text', 'text');
  assign('textSecondary', 'textSecondary');
  assign('textMuted', 'textMuted');
  assign('accent', 'accent');
  assign('accentSoft', 'accentSoft');
  assign('border', 'border');
  assign('navBg', 'navBg');
  assign('navBorder', 'navBorder');
  assign('securityPositive', 'securityPositive');
  assign('errorText', 'errorText');
  assign('chatIncomingBg', 'chatIncomingBg');
  assign('chatOutgoingBg', 'chatOutgoingBg');

  if (tokens.brand && !patch.accent) patch.accent = tokens.brand;
  return Object.keys(patch).length ? patch : null;
}

function mapComponentStyles(components?: Record<string, StudioComponentDef> | null): Partial<ShellTheme> | null {
  if (!components) return null;
  const patch: Partial<ShellTheme> = {};
  const assign = (key: keyof ShellTheme, value: unknown) => {
    if (typeof value === 'string' && value) (patch as Record<string, string>)[key as string] = value;
  };

  const chatBubble = components['chats/ChatBubble'];
  if (chatBubble?.styles) {
    assign('chatIncomingBg', chatBubble.styles.incomingBg || chatBubble.styles.background);
    assign('chatOutgoingBg', chatBubble.styles.outgoingBg || chatBubble.styles.background);
  }

  const messageInput = components['chats/MessageInput'];
  if (messageInput?.styles) {
    assign('inputBg', messageInput.styles.background);
    assign('inputBorder', messageInput.styles.borderColor || messageInput.styles.border);
  }

  const profileHeader = components['you/ProfileHeader'];
  if (profileHeader?.styles?.accent) assign('accent', profileHeader.styles.accent);

  const feedCard = components['drops/FeedCard'];
  if (feedCard?.styles?.surface) assign('surface', feedCard.styles.surface);

  const signInCard = components['auth/SignInCard'];
  if (signInCard?.styles?.surface) assign('surface', signInCard.styles.surface);
  if (signInCard?.styles?.border) assign('border', signInCard.styles.border);

  const primaryButton = components['auth/PrimaryButton'];
  if (primaryButton?.styles?.background) assign('accent', primaryButton.styles.background);

  const textField = components['auth/TextField'];
  if (textField?.styles?.background) assign('inputBg', textField.styles.background);
  if (textField?.styles?.border) assign('inputBorder', textField.styles.border);

  const signInHeader = components['auth/SignInHeader'];
  if (signInHeader?.styles?.titleColor) assign('text', signInHeader.styles.titleColor);

  return Object.keys(patch).length ? patch : null;
}

function collectComponentStrings(components?: Record<string, StudioComponentDef> | null): Record<string, string> {
  if (!components) return {};
  const out: Record<string, string> = {};
  for (const comp of Object.values(components)) {
    for (const [key, value] of Object.entries(comp.strings || {})) {
      if (typeof value === 'string' && value) out[key] = value;
    }
  }
  return out;
}

export function resolveShellThemeForPreview(mode: ShellMode): ShellTheme {
  const base = getShellTheme(mode);
  if (!isStudioPreview() || !overlay) return base;
  const themePatch = mapThemeTokens(mode, overlay.theme);
  const componentPatch = mapComponentStyles(overlay.components);
  const merged = { ...base, ...(themePatch || {}), ...(componentPatch || {}) };
  return merged;
}

export async function fetchStudioPreviewOverlay(): Promise<StudioPreviewOverlay | null> {
  if (!isStudioPreview() || typeof window === 'undefined') return null;
  const base = window.location.origin;
  try {
    const res = await fetch(`${base}/__studio/overlay.json`, { cache: 'no-store' });
    if (!res.ok) return null;
    const data = (await res.json()) as StudioPreviewOverlay & { ok?: boolean };
    if (!data || data.ok === false) return null;
    overlay = data;
    stringOverrides = { ...(data.strings || {}), ...collectComponentStrings(data.components) };
    notify();
    return data;
  } catch {
    return null;
  }
}

export function startStudioPreviewRuntime(): () => void {
  if (!isStudioPreview() || typeof window === 'undefined') return () => {};

  void fetchStudioPreviewOverlay();

  const onRefresh = () => {
    void fetchStudioPreviewOverlay();
  };

  const onMessage = (e: MessageEvent) => {
    if (e.data?.type === 'studio:overlay:refresh') {
      void fetchStudioPreviewOverlay();
    }
  };

  window.addEventListener('circle-studio-overlay-refresh', onRefresh);
  window.addEventListener('message', onMessage);

  const poll = window.setInterval(() => {
    void fetchStudioPreviewOverlay();
  }, 1200);

  return () => {
    window.removeEventListener('circle-studio-overlay-refresh', onRefresh);
    window.removeEventListener('message', onMessage);
    window.clearInterval(poll);
  };
}
