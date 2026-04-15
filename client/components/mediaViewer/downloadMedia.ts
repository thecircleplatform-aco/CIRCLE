import * as FileSystem from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { Alert, Platform, Share } from 'react-native';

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

  const base = FileSystem.cacheDirectory;
  if (!base) {
    await Share.share({ url: safe });
    return;
  }
  const target = `${base}${suggestedName || `circle-${Date.now()}.jpg`}`;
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
