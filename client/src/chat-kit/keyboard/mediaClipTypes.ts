import type { Asset } from 'expo-media-library';

import type { PickedVideo } from '@/lib/videoSend';

export type MediaKind = 'photo' | 'video' | 'audio';

export type WebMediaPick = {
  key: string;
  uri: string;
  /** Optional static thumb (cache / audio / video placeholder). */
  thumbUri?: string;
  isVideo: boolean;
  isAudio: boolean;
  kind: MediaKind;
  name: string;
};

export type MediaClipRef =
  | { type: 'native'; id: string; asset: Asset; label: string }
  | { type: 'web'; id: string; pick: WebMediaPick }
  | { type: 'camera'; id: string; uri: string; width: number; height: number }
  | { type: 'picked_video'; id: string; picked: PickedVideo };

export type ResolvedMediaClip =
  | { kind: 'image'; uri: string; width: number; height: number }
  | { kind: 'video'; picked: PickedVideo };

export function mediaClipThumbUri(item: MediaClipRef): string {
  if (item.type === 'native') return item.asset.uri;
  if (item.type === 'web') return item.pick.thumbUri || item.pick.uri;
  if (item.type === 'picked_video') return item.picked.uri;
  return item.uri;
}

export function mediaClipIsVideo(item: MediaClipRef): boolean {
  if (item.type === 'native') return item.asset.mediaType === 'video';
  if (item.type === 'web') return item.pick.isVideo;
  if (item.type === 'picked_video') return true;
  return false;
}

export function mediaClipIsAudio(item: MediaClipRef): boolean {
  if (item.type === 'native') return item.asset.mediaType === 'audio';
  if (item.type === 'web') return item.pick.isAudio;
  return false;
}

export function mediaClipLabel(item: MediaClipRef): string {
  if (item.type === 'native') return item.label;
  if (item.type === 'web') return item.pick.name;
  if (item.type === 'picked_video') return 'Video';
  return 'Camera photo';
}

/** Merge new clips into an existing composer tray without duplicates. */
export function mergeMediaClipRefs(prev: MediaClipRef[], next: MediaClipRef[]): MediaClipRef[] {
  const seen = new Set(prev.map((c) => c.id));
  const added = next.filter((c) => !seen.has(c.id));
  return [...prev, ...added];
}
