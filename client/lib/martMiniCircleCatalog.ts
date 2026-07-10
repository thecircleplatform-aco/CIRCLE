import type { CircleCatalogItem, CircleCatalogKind } from './circleCatalogApi';
import { OFFICIAL_PUBLISHER_FALLBACK } from './officialPublisher';

/** Mini-circles shown in Mart (excludes creator_store / video_rooms marketplace items). */
export const MART_MINI_CIRCLE_KINDS: readonly CircleCatalogKind[] = [
  'circle_studio',
  'circle_manager',
  'save_messages',
  'pinned_messages',
  'rivenn_ai',
  'ghost_security',
  'ai_support',
  'translator',
  'web_console',
  'family',
  'class_study',
  'circle_notes',
  'smart_reminders',
] as const;

export function isMartMiniCircleKind(kind: string): kind is CircleCatalogKind {
  return (MART_MINI_CIRCLE_KINDS as readonly string[]).includes(kind);
}

/** Mini-circles with an in-app screen (installed from Mart or Chats). */
export const OPENABLE_MINI_CIRCLE_KINDS: readonly CircleCatalogKind[] = [
  'circle_studio',
  'circle_manager',
  'save_messages',
  'pinned_messages',
  'rivenn_ai',
  'ghost_security',
  'ai_support',
  'translator',
  'web_console',
  'family',
  'class_study',
  'circle_notes',
  'smart_reminders',
];

export function isOpenableMiniCircle(kind: CircleCatalogKind): boolean {
  return (OPENABLE_MINI_CIRCLE_KINDS as readonly string[]).includes(kind);
}

export const MINI_CIRCLE_KINDS_NEEDING_NAME: readonly CircleCatalogKind[] = ['family', 'class_study'];

export type MiniCircleVisual = {
  accent: string;
  accentSoft: string;
  coverGradient: [string, string];
  tag: string;
};

export const MINI_CIRCLE_VISUALS: Record<CircleCatalogKind, MiniCircleVisual> = {
  circle_studio: {
    accent: '#7c3aed',
    accentSoft: 'rgba(124, 58, 237, 0.18)',
    coverGradient: ['#4c1d95', '#a78bfa'],
    tag: 'Studio',
  },
  circle_manager: {
    accent: '#0d9488',
    accentSoft: 'rgba(13, 148, 136, 0.18)',
    coverGradient: ['#134e4a', '#2dd4bf'],
    tag: 'Manager',
  },
  save_messages: {
    accent: '#229ED9',
    accentSoft: 'rgba(34, 158, 217, 0.18)',
    coverGradient: ['#0c4a6e', '#229ED9'],
    tag: 'Personal',
  },
  pinned_messages: {
    accent: '#f59e0b',
    accentSoft: 'rgba(245, 158, 11, 0.18)',
    coverGradient: ['#78350f', '#f59e0b'],
    tag: 'Pins',
  },
  rivenn_ai: {
    accent: '#06b6d4',
    accentSoft: 'rgba(6, 182, 212, 0.18)',
    coverGradient: ['#164e63', '#22d3ee'],
    tag: 'AI Coach',
  },
  ghost_security: {
    accent: '#10b981',
    accentSoft: 'rgba(16, 185, 129, 0.18)',
    coverGradient: ['#064e3b', '#34d399'],
    tag: 'Security',
  },
  ai_support: {
    accent: '#3b82f6',
    accentSoft: 'rgba(59, 130, 246, 0.18)',
    coverGradient: ['#1e3a8a', '#60a5fa'],
    tag: '24/7 Help',
  },
  translator: {
    accent: '#8b5cf6',
    accentSoft: 'rgba(139, 92, 246, 0.18)',
    coverGradient: ['#4c1d95', '#a78bfa'],
    tag: 'Translate',
  },
  web_console: {
    accent: '#0ea5e9',
    accentSoft: 'rgba(14, 165, 233, 0.18)',
    coverGradient: ['#0c4a6e', '#38bdf8'],
    tag: 'Secure web',
  },
  family: {
    accent: '#ec4899',
    accentSoft: 'rgba(236, 72, 153, 0.18)',
    coverGradient: ['#831843', '#f472b6'],
    tag: 'Family',
  },
  class_study: {
    accent: '#6366f1',
    accentSoft: 'rgba(99, 102, 241, 0.18)',
    coverGradient: ['#312e81', '#818cf8'],
    tag: 'Study',
  },
  circle_notes: {
    accent: '#14b8a6',
    accentSoft: 'rgba(20, 184, 166, 0.18)',
    coverGradient: ['#134e4a', '#2dd4bf'],
    tag: 'Notes',
  },
  smart_reminders: {
    accent: '#f97316',
    accentSoft: 'rgba(249, 115, 22, 0.18)',
    coverGradient: ['#7c2d12', '#fb923c'],
    tag: 'Reminders',
  },
  circle_broadcast: {
    accent: '#229ED9',
    accentSoft: 'rgba(34, 158, 217, 0.18)',
    coverGradient: ['#0c4a6e', '#229ED9'],
    tag: 'Official',
  },
  video_rooms: {
    accent: '#64748b',
    accentSoft: 'rgba(100, 116, 139, 0.18)',
    coverGradient: ['#1e293b', '#94a3b8'],
    tag: 'Rooms',
  },
  creator_store: {
    accent: '#64748b',
    accentSoft: 'rgba(100, 116, 139, 0.18)',
    coverGradient: ['#1e293b', '#94a3b8'],
    tag: 'Store',
  },
};

export const FALLBACK_MART_MINI_CIRCLES: CircleCatalogItem[] = [
  {
    id: 'local-circle-studio',
    slug: 'circle-studio',
    title: 'Circle Studio',
    description:
      'Create and manage Circles and programmable Mini Circles from one workspace.',
    iconUrl: 'mart:class-study-cover',
    bannerUrl: 'mart:class-study-cover',
    kind: 'circle_studio',
    status: 'published',
    sortOrder: 5,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-circle-manager',
    slug: 'circle-manager',
    title: 'Circle Manager',
    description:
      'Advanced controls for your Circles — AI connections, moderation tools, admin dashboards, and member management.',
    iconUrl: 'mart:class-study-cover',
    bannerUrl: 'mart:class-study-cover',
    kind: 'circle_manager',
    status: 'published',
    sortOrder: 6,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-save-messages',
    slug: 'save-messages',
    title: 'Saved Messages',
    description:
      'Save messages from any chat into one personal feed. Tap a saved item to jump back to the original message.',
    iconUrl: 'mart:save-messages-cover',
    bannerUrl: 'mart:save-messages-cover',
    kind: 'save_messages',
    status: 'published',
    sortOrder: 10,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-pinned-messages',
    slug: 'pinned-messages',
    title: 'Pinned Messages',
    description: 'Every message you pinned across chats — one feed with links back to the source.',
    iconUrl: 'mart:pinned-messages-cover',
    bannerUrl: 'mart:pinned-messages-cover',
    kind: 'pinned_messages',
    status: 'published',
    sortOrder: 20,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-rivenn-ai',
    slug: 'rivenn-ai',
    title: 'Rivenn AI Chat',
    description: 'Your in-circle AI coach — ask Rivenn for help, drafts, and ideas without leaving chat.',
    iconUrl: 'mart:rivenn-ai-cover',
    bannerUrl: 'mart:rivenn-ai-cover',
    kind: 'rivenn_ai',
    status: 'published',
    sortOrder: 30,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-ghost-security',
    slug: 'ghost-security',
    title: 'Ghost Security Chat',
    description: 'Protected chats with Ghost mode — blur previews, lock threads, and security tooling.',
    iconUrl: 'mart:ghost-security-cover',
    bannerUrl: 'mart:ghost-security-cover',
    kind: 'ghost_security',
    status: 'published',
    sortOrder: 40,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-ai-support',
    slug: 'ai-support-247',
    title: 'AI Support 24/7',
    description: 'Circle AI Support any time — troubleshooting, summaries, and guided help day or night.',
    iconUrl: 'mart:ai-support-cover',
    bannerUrl: 'mart:ai-support-cover',
    kind: 'ai_support',
    status: 'published',
    sortOrder: 50,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-translator',
    slug: 'translator',
    title: 'Translator',
    description: 'Translate messages and compose in any language — built into your chats.',
    iconUrl: 'mart:translator-cover',
    bannerUrl: 'mart:translator-cover',
    kind: 'translator',
    status: 'published',
    sortOrder: 60,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-web-console',
    slug: 'web-console',
    title: 'Web Console',
    description:
      'Secure in-app browser. Links from chats open with a choice: Web Console (scanned, safer) or your device browser.',
    iconUrl: 'mart:web-console-cover',
    bannerUrl: 'mart:web-console-cover',
    kind: 'web_console',
    status: 'published',
    sortOrder: 70,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-family',
    slug: 'family',
    title: 'Family Circle',
    description: 'A private circle for your family — chat, members, and shared space.',
    iconUrl: 'mart:family-cover',
    bannerUrl: 'mart:family-cover',
    kind: 'family',
    status: 'published',
    sortOrder: 80,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-class-study',
    slug: 'class-study',
    title: 'Class / Study Circle',
    description: 'Run a class or study group with channels, members, and shared study space.',
    iconUrl: 'mart:class-study-cover',
    bannerUrl: 'mart:class-study-cover',
    kind: 'class_study',
    status: 'published',
    sortOrder: 90,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-circle-notes',
    slug: 'circle-notes',
    title: 'Circle Notes',
    description: 'Quick personal notes circle — jot ideas and to-dos in one place.',
    iconUrl: 'mart:circle-notes-cover',
    bannerUrl: 'mart:circle-notes-cover',
    kind: 'circle_notes',
    status: 'published',
    sortOrder: 100,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
  {
    id: 'local-smart-reminders',
    slug: 'smart-reminders',
    title: 'Smart Reminders',
    description: 'Reminders tied to your chats and circles — never miss a follow-up.',
    iconUrl: 'mart:smart-reminders-cover',
    bannerUrl: 'mart:smart-reminders-cover',
    kind: 'smart_reminders',
    status: 'published',
    sortOrder: 110,
    installed: false,
    ...OFFICIAL_PUBLISHER_FALLBACK,
  },
];

export function miniCircleVisual(kind: CircleCatalogKind): MiniCircleVisual {
  return MINI_CIRCLE_VISUALS[kind] ?? MINI_CIRCLE_VISUALS.save_messages;
}

/** Merge API catalog with local fallbacks so new mini-circles appear before server deploy catches up. */
export function mergeMartCatalogItems(
  apiItems: CircleCatalogItem[],
  fallbackItems: readonly CircleCatalogItem[] = FALLBACK_MART_MINI_CIRCLES
): CircleCatalogItem[] {
  const byKind = new Map<CircleCatalogKind, CircleCatalogItem>();
  for (const item of fallbackItems) {
    if (isMartMiniCircleKind(item.kind)) byKind.set(item.kind, item);
  }
  for (const item of apiItems) {
    if (!isMartMiniCircleKind(item.kind)) continue;
    const prev = byKind.get(item.kind);
    byKind.set(item.kind, prev ? { ...prev, ...item } : item);
  }
  return [...byKind.values()].sort(
    (a, b) => a.sortOrder - b.sortOrder || a.title.localeCompare(b.title)
  );
}
