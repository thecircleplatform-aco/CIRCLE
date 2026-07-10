/** Android home-screen shortcut URLs (handled by CircleDeepLinkListener). */
export const CIRCLE_QUICK_ACTION_URLS = {
  chats: 'circle://open/chats',
  drops: 'circle://open/drops',
  explore: 'circle://open/explore',
  newChat: 'circle://chat/dm',
} as const;

export type QuickActionId = keyof typeof CIRCLE_QUICK_ACTION_URLS;

export function quickActionUrl(id: QuickActionId): string {
  return CIRCLE_QUICK_ACTION_URLS[id];
}
