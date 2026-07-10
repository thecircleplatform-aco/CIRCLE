import { Alert, Image, Platform } from 'react-native';

import type { Asset } from 'expo-media-library';

import type { PickedVideo } from '@/lib/videoSend';
import { VIDEO_PICK_MAX_DURATION_SEC, videoExtFromMime } from '@/lib/videoSend';

import type { MediaClipRef, ResolvedMediaClip } from './mediaClipTypes';

let MediaLibrary: typeof import('expo-media-library') | null = null;
if (Platform.OS !== 'web') {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  MediaLibrary = require('expo-media-library');
}

async function resolveNativeAsset(asset: Asset): Promise<ResolvedMediaClip | null> {
  if (!MediaLibrary) return null;
  try {
    const full = await MediaLibrary.getAssetInfoAsync(asset, { shouldDownloadFromNetwork: true });
    const uri = full.localUri || full.uri;
    if (asset.mediaType === 'audio') return null;
    if (asset.mediaType === 'video') {
      const lower = (full.filename || '').toLowerCase();
      const mimeType =
        lower.endsWith('.mov') || lower.endsWith('.qt') ? 'video/quicktime' : 'video/mp4';
      const rawDurationMs = Math.max(0, Math.round((full.duration || 0) * 1000));
      const durationMs = Math.min(rawDurationMs, VIDEO_PICK_MAX_DURATION_SEC * 1000);
      if (rawDurationMs > VIDEO_PICK_MAX_DURATION_SEC * 1000) {
        Alert.alert('Video limited', `Only the first ${VIDEO_PICK_MAX_DURATION_SEC} seconds will be sent.`);
      }
      const picked: PickedVideo = {
        uri,
        width: full.width,
        height: full.height,
        durationMs,
        mimeType,
        ext: videoExtFromMime(mimeType),
      };
      return { kind: 'video', picked };
    }
    return { kind: 'image', uri, width: full.width, height: full.height };
  } catch (e) {
    Alert.alert('Could not open media', e instanceof Error ? e.message : String(e));
    return null;
  }
}

function resolveWebPick(pick: MediaClipRef & { type: 'web' }): Promise<ResolvedMediaClip | null> {
  if (pick.pick.isAudio) return Promise.resolve(null);
  if (pick.pick.isVideo) {
    return Promise.resolve({
      kind: 'video',
      picked: {
        uri: pick.pick.uri,
        width: 1280,
        height: 720,
        durationMs: 0,
        mimeType: 'video/mp4',
        ext: 'mp4',
      },
    });
  }
  return new Promise((resolve) => {
    Image.getSize(
      pick.pick.uri,
      (w, h) => resolve({ kind: 'image', uri: pick.pick.uri, width: w, height: h }),
      () => resolve({ kind: 'image', uri: pick.pick.uri, width: 1600, height: 1200 })
    );
  });
}

export async function resolveMediaClip(item: MediaClipRef): Promise<ResolvedMediaClip | null> {
  if (item.type === 'native') return resolveNativeAsset(item.asset);
  if (item.type === 'web') return resolveWebPick(item);
  if (item.type === 'picked_video') return { kind: 'video', picked: item.picked };
  return { kind: 'image', uri: item.uri, width: item.width, height: item.height };
}

export async function resolveMediaClipBatch(items: MediaClipRef[]): Promise<ResolvedMediaClip[]> {
  const out: ResolvedMediaClip[] = [];
  for (const item of items) {
    const resolved = await resolveMediaClip(item);
    if (resolved) out.push(resolved);
  }
  return out;
}
