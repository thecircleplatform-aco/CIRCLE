import type { CreateDropBody, DropPostType } from './dropsApi';
import type { DropComposerAudienceState } from './dropAudienceTypes';
import { extractHashtagsFromCaption } from './dropAudienceTypes';

export type DropComposerMediaInput = {
  text: string;
  title?: string;
  imageUrls?: string[];
  videoUrl?: string | null;
  advanced?: boolean;
  imageEdits?: Record<string, unknown>;
  audience?: DropComposerAudienceState;
};

export function inferDropPostType(input: {
  videoUrl?: string | null;
  imageUrls?: string[];
}): DropPostType {
  if (input.videoUrl) return 'video';
  const imgs = input.imageUrls ?? [];
  if (imgs.length > 1) return 'carousel';
  if (imgs.length === 1) return 'image';
  return 'text';
}

export function buildCreateDropBody(
  input: DropComposerMediaInput & { circleId: string | null }
): CreateDropBody {
  const text = input.text.trim();
  const imageUrls = input.imageUrls?.length ? input.imageUrls : undefined;
  const postType = inferDropPostType({ videoUrl: input.videoUrl, imageUrls });
  const payload: Record<string, unknown> | undefined =
    input.advanced || input.title
      ? {
          ...(input.title ? { title: input.title.trim() } : {}),
          ...(input.advanced ? { advanced: true } : {}),
          ...(input.imageEdits ? { imageEdits: input.imageEdits } : {}),
        }
      : undefined;

  const composerTags = extractHashtagsFromCaption(text);
  const audience = input.audience;

  return {
    text,
    imageUrl: imageUrls?.[0],
    imageUrls,
    videoUrl: input.videoUrl ?? undefined,
    circleId: input.circleId,
    visibility: 'circle',
    postType,
    payload: payload && Object.keys(payload).length ? payload : undefined,
    audienceMode: audience?.mode ?? 'everyone',
    audiencePool: audience?.pool ?? 'circle_members',
    audienceFilters: audience?.filters,
    audienceAi: audience?.aiMeta,
    composerTags: composerTags.length ? composerTags : undefined,
  };
}

export function resolveDefaultCircleId(
  circles: { circleId: string }[],
  hints: { lastUsed?: string | null; filterSelected?: string | null }
): string | null {
  const ids = new Set(circles.map((c) => c.circleId));
  if (hints.filterSelected && ids.has(hints.filterSelected)) return hints.filterSelected;
  if (hints.lastUsed && ids.has(hints.lastUsed)) return hints.lastUsed;
  return circles[0]?.circleId ?? null;
}
