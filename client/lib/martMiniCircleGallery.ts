import type { CircleCatalogItem, CircleCatalogKind } from './circleCatalogApi';
import { miniCircleCoverImageSource } from './martMiniCircleAssets';
import { miniCircleVisual } from './martMiniCircleCatalog';

export type MartGallerySlide = {
  id: string;
  headline: string;
  subline: string;
  source: number | { uri: string };
  accent: string;
};

const GALLERY_COPY: Record<
  CircleCatalogKind,
  Array<{ headline: string; subline: string }>
> = {
  save_messages: [
    { headline: 'Save any message', subline: 'Bookmark chats in one tap from the toolbox.' },
    { headline: 'Organized vault', subline: 'Search saved snippets across all your circles.' },
    { headline: 'Private by default', subline: 'Your saved messages stay in your mini-circle.' },
  ],
  pinned_messages: [
    { headline: 'Pin what matters', subline: 'Keep key messages at the top of any chat.' },
    { headline: 'Quick recall', subline: 'Jump back to pinned refs without scrolling.' },
    { headline: 'Team alignment', subline: 'Share pinned context across your circle.' },
  ],
  rivenn_ai: [
    { headline: 'In-chat coach', subline: 'Rivenn helps you draft and refine replies live.' },
    { headline: 'Context aware', subline: 'Suggestions based on the conversation flow.' },
    { headline: 'Always on', subline: 'Open the coach from the emoji keyboard tab.' },
  ],
  ghost_security: [
    { headline: 'Ghost mode', subline: 'Control visibility and session privacy in chats.' },
    { headline: 'Security checks', subline: 'Review active sessions and linked devices.' },
    { headline: 'Peace of mind', subline: 'Built for users who take privacy seriously.' },
  ],
  ai_support: [
    { headline: 'Circle AI Support', subline: 'Full-screen help for account and product questions.' },
    { headline: 'Guided answers', subline: 'Step-by-step flows for common issues.' },
    { headline: 'Always available', subline: 'No wait times — support when you need it.' },
  ],
  translator: [
    { headline: 'Translate inline', subline: 'Read and reply in any language in your chats.' },
    { headline: 'Smart detection', subline: 'Auto-detect message language before translating.' },
    { headline: 'Per-chat memory', subline: 'Remembers your preferred languages per circle.' },
  ],
  web_console: [
    { headline: 'Secure browsing', subline: 'Open links inside a guarded web console.' },
    { headline: 'Link guard', subline: 'Warnings before leaving trusted Circle surfaces.' },
    { headline: 'Desktop ready', subline: 'Same protection on mobile and desktop.' },
  ],
  family: [
    { headline: 'Family circle', subline: 'A private space for household coordination.' },
    { headline: 'Shared calendar', subline: 'Plans, reminders, and updates in one place.' },
    { headline: 'Invite only', subline: 'You control who joins your family mini-circle.' },
  ],
  class_study: [
    { headline: 'Study groups', subline: 'Class circles with notes, files, and chat.' },
    { headline: 'Assignment hub', subline: 'Keep coursework organized by subject.' },
    { headline: 'Educator friendly', subline: 'Moderation tools for teachers and admins.' },
  ],
  circle_notes: [
    { headline: 'Circle Notes', subline: 'Capture ideas without leaving your chats.' },
    { headline: 'Linked to context', subline: 'Notes tied to the circle they belong to.' },
    { headline: 'Fast capture', subline: 'Quick entry from the mini-circle home.' },
  ],
  smart_reminders: [
    { headline: 'Smart reminders', subline: 'Nudges based on chat activity and deadlines.' },
    { headline: 'Snooze & repeat', subline: 'Flexible schedules that match how you work.' },
    { headline: 'Cross-circle', subline: 'One reminder surface for all your circles.' },
  ],
  circle_studio: [
    { headline: 'Circle Studio', subline: 'Publish public circles to Explore and Mart.' },
    { headline: 'Brand kit', subline: 'Icons, banners, and handles in one wizard.' },
    { headline: 'Founder tools', subline: 'Admin badge and moderation for your community.' },
  ],
  circle_manager: [
    { headline: 'Circle Manager', subline: 'Operate multiple circles from a single dashboard.' },
    { headline: 'Member insights', subline: 'See growth, activity, and moderation queue.' },
    { headline: 'Mart ready', subline: 'Manage catalog presence and updates.' },
  ],
  video_rooms: [
    { headline: 'Video rooms', subline: 'Voice and video spaces inside your circle.' },
    { headline: 'Drop-in friendly', subline: 'Join rooms without leaving the app.' },
    { headline: 'Host controls', subline: 'Mute, invite, and manage participants.' },
  ],
  creator_store: [
    { headline: 'Creator store', subline: 'Sell digital goods to your community.' },
    { headline: 'Listings', subline: 'Products with reviews and checkout.' },
    { headline: 'Analytics', subline: 'Track views and conversions.' },
  ],
};

export function miniCircleGallerySlides(item: CircleCatalogItem): MartGallerySlide[] {
  const kind = item.kind;
  const cover = miniCircleCoverImageSource(item);
  const accent = miniCircleVisual(kind).accent;
  const copy = GALLERY_COPY[kind] ?? GALLERY_COPY.save_messages;

  return copy.map((slide, idx) => ({
    id: `${kind}-gallery-${idx}`,
    headline: slide.headline,
    subline: slide.subline,
    source: cover,
    accent,
  }));
}

export function isTrendingCatalogItem(
  item: CircleCatalogItem,
  trending: CircleCatalogItem[]
): boolean {
  return trending.some((t) => t.kind === item.kind);
}

export function formatCatalogUpdatedAt(ts?: number): string {
  if (!ts || ts <= 0) return 'Recently';
  const d = new Date(ts);
  if (Number.isNaN(d.getTime())) return 'Recently';
  return d.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}
