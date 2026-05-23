import { useCallback, useMemo } from 'react';
import * as Clipboard from 'expo-clipboard';
import { Alert, Platform, Share } from 'react-native';

import { buildVoiceRoomInviteUrl } from '../../lib/voiceRoomInviteUrl';
import type { VoiceRoomChromeLabels } from './voiceRoomChromeLabels';

export function useVoiceRoomInvite(
  meetingId: string,
  circleId: string | null | undefined,
  labels: VoiceRoomChromeLabels,
  inviteLocaleZh?: boolean
) {
  const inviteUrl = useMemo(
    () => buildVoiceRoomInviteUrl(meetingId, circleId ?? null),
    [meetingId, circleId]
  );

  const onCopyInvite = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(inviteUrl);
      Alert.alert(labels.copied, labels.copiedBody);
    } catch (e) {
      console.warn('[VoiceRoom] copy invite', e);
    }
  }, [inviteUrl, labels.copied, labels.copiedBody]);

  const onShareInvite = useCallback(async () => {
    const text = inviteLocaleZh
      ? `加入 Circle 通话：\n${inviteUrl}`
      : `Join this Circle call:\n${inviteUrl}`;
    try {
      if (Platform.OS === 'web' && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: inviteLocaleZh ? 'Circle 通话' : 'Circle call',
          text,
          url: inviteUrl,
        });
        return;
      }
      if (Platform.OS !== 'web') {
        await Share.share(
          Platform.OS === 'ios'
            ? { message: text, url: inviteUrl }
            : { message: text, title: inviteLocaleZh ? 'Circle 语音' : 'Circle voice' }
        );
        return;
      }
      await Clipboard.setStringAsync(inviteUrl);
      Alert.alert(labels.copied, labels.copiedBody);
    } catch (e: unknown) {
      const name =
        typeof e === 'object' && e && 'name' in e ? String((e as { name?: string }).name) : '';
      const msg = typeof e === 'object' && e && 'message' in e ? String((e as { message?: string }).message) : '';
      if (name === 'AbortError' || msg.includes('cancel') || msg.includes('Cancel')) return;
      try {
        await Clipboard.setStringAsync(inviteUrl);
        Alert.alert(labels.copied, labels.copiedBody);
      } catch {
        /* */
      }
    }
  }, [inviteLocaleZh, inviteUrl, labels.copied, labels.copiedBody]);

  return { inviteUrl, onCopyInvite, onShareInvite };
}
