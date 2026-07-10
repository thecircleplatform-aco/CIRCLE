import type { CircleCatalogItem, CircleCatalogKind } from './circleCatalogApi';
import { FALLBACK_MART_MINI_CIRCLES, miniCircleVisual } from './martMiniCircleCatalog';
import { SAVE_MESSAGES_DISPLAY_TITLE } from './miniCircleRoutes';

/** Mart cover asset keys (server catalog banner_url / icon_url). */
export const MART_COVER_KEYS: Record<CircleCatalogKind, string> = {
  circle_studio: 'mart:class-study-cover',
  save_messages: 'mart:save-messages-cover',
  pinned_messages: 'mart:pinned-messages-cover',
  rivenn_ai: 'mart:rivenn-ai-cover',
  ghost_security: 'mart:ghost-security-cover',
  ai_support: 'mart:ai-support-cover',
  translator: 'mart:translator-cover',
  web_console: 'mart:web-console-cover',
  family: 'mart:family-cover',
  class_study: 'mart:class-study-cover',
  circle_notes: 'mart:circle-notes-cover',
  smart_reminders: 'mart:smart-reminders-cover',
  circle_manager: 'mart:class-study-cover',
  circle_broadcast: 'mart:circle-official-logo',
  video_rooms: 'mart:save-messages-cover',
  creator_store: 'mart:save-messages-cover',
};

const MART_COVER_MODULES: Partial<Record<CircleCatalogKind, number>> = {
  circle_studio: require('../assets/mart/class-study-cover.webp'),
  save_messages: require('../assets/mart/save-messages-cover.webp'),
  pinned_messages: require('../assets/mart/pinned-messages-cover.webp'),
  rivenn_ai: require('../assets/mart/rivenn-ai-cover.webp'),
  ghost_security: require('../assets/mart/ghost-security-cover.webp'),
  ai_support: require('../assets/mart/ai-support-cover.webp'),
  translator: require('../assets/mart/translator-cover.webp'),
  web_console: require('../assets/mart/web-console-cover.webp'),
  family: require('../assets/mart/family-cover.webp'),
  class_study: require('../assets/mart/class-study-cover.webp'),
  circle_notes: require('../assets/mart/circle-notes-cover.webp'),
  smart_reminders: require('../assets/mart/smart-reminders-cover.webp'),
};

export const SAVE_MESSAGES_COVER = MART_COVER_MODULES.save_messages!;

export const FALLBACK_SAVE_MESSAGES_CATALOG: CircleCatalogItem = {
  ...FALLBACK_MART_MINI_CIRCLES[0],
  title: SAVE_MESSAGES_DISPLAY_TITLE,
};

export { FALLBACK_MART_MINI_CIRCLES };

const KEY_TO_KIND = Object.fromEntries(
  Object.entries(MART_COVER_KEYS).map(([kind, key]) => [key, kind])
) as Record<string, CircleCatalogKind>;

export function martCoverKeyForKind(kind: CircleCatalogKind): string {
  return MART_COVER_KEYS[kind] ?? MART_COVER_KEYS.save_messages;
}

export function resolveMiniCircleCover(item: CircleCatalogItem | null): number | string {
  const url = item?.bannerUrl?.trim();
  if (url && !url.startsWith('mart:')) return url;

  const kind =
    item?.kind ??
    (url ? KEY_TO_KIND[url] : undefined) ??
    (url === 'mart:save-messages-cover' ? 'save_messages' : undefined);

  if (kind && MART_COVER_MODULES[kind]) {
    return MART_COVER_MODULES[kind]!;
  }

  return SAVE_MESSAGES_COVER;
}

/** Normalized expo-image source for bundled or remote mini-circle covers. */
export function miniCircleCoverImageSource(
  item: CircleCatalogItem | null
): number | { uri: string } {
  const cover = resolveMiniCircleCover(item);
  if (typeof cover === 'number') return cover;
  return { uri: cover };
}

export function hasBundledMiniCircleCover(kind: CircleCatalogKind): boolean {
  return Boolean(MART_COVER_MODULES[kind]);
}

export function resolveMiniCircleAccent(item: CircleCatalogItem | null): string {
  if (!item?.kind) return miniCircleVisual('save_messages').accent;
  return miniCircleVisual(item.kind).accent;
}
