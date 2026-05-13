import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Alert, Platform, Share } from 'react-native';

import { ensureNativeCircleMediaLayout, circleMediaSubdirForKind } from '../../lib/circleMediaFolders';
import { sanitizePublicMediaUrl } from '../../lib/sanitizeMediaUrl';

export async function downloadChatImage(
  url: string,
  suggestedName: string
): Promise<void> {
  const safe = sanitizePublicMediaUrl(url) || url;
  if (Platform.OS === 'web') {
    const res = await fetch(safe);
    if (!res.ok) {
      throw new Error(`Download failed (${res.status})`);
    }
    const blob = await res.blob();
    const objectUrl = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = suggestedName || 'circle-image.jpg';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(objectUrl);
    return;
  }

  const circleRoot = await ensureNativeCircleMediaLayout();
  const base = circleRoot ?? FileSystem.cacheDirectory;
  if (!base) {
    await Share.share({ url: safe });
    return;
  }
  const sub = circleMediaSubdirForKind('image');
  const name = (suggestedName || `circle-${Date.now()}.jpg`).replace(/^[/\\]+/, '').replace(/\.\./g, '_');
  const target = circleRoot ? `${base}${sub}/${name}` : `${base}${name}`;
  const dl = await FileSystem.downloadAsync(safe, target);
  const canShare = await Sharing.isAvailableAsync();
  if (canShare) {
    await Sharing.shareAsync(dl.uri, {
      mimeType: 'image/jpeg',
      dialogTitle: 'Save or share image',
    });
  } else {
    await Share.share({ url: dl.uri });
  }
}

export function alertDownloadError(e: unknown) {
  const m = e instanceof Error ? e.message : String(e);
  Alert.alert('Download', m);
}
