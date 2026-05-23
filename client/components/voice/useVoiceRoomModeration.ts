import { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';

import { hostVoiceRoomActionApi } from '../../lib/circleSpacesApi';
import { subscribeVoiceModerationEvents } from '../../lib/voiceRoomSignaling';
import {
  canModerateVoiceRoom,
  normCircleUserId,
  voiceRoomChromeLabels,
  type VoiceRoomChromeLabels,
} from './voiceRoomChromeLabels';

type Params = {
  signalingRoomId: string;
  selfUserId?: string | null;
  hostUserId?: string | null;
  mode: 'voice' | 'video';
  inviteLocaleZh?: boolean;
  onForceLeave: () => void;
};

export function useVoiceRoomModeration({
  signalingRoomId,
  selfUserId,
  hostUserId,
  mode,
  inviteLocaleZh,
  onForceLeave,
}: Params) {
  const labels = useMemo(() => voiceRoomChromeLabels(inviteLocaleZh), [inviteLocaleZh]);
  const canModerate = canModerateVoiceRoom(selfUserId, hostUserId, signalingRoomId);
  const moderationRoomId = canModerate ? String(signalingRoomId) : '';
  const selfCircleIdNorm = normCircleUserId(selfUserId);
  const [endingRoom, setEndingRoom] = useState(false);

  useEffect(() => {
    if (!selfUserId) return;
    const off = subscribeVoiceModerationEvents(selfUserId, (event) => {
      if (event.roomId !== signalingRoomId) return;
      if (event.type === 'host_muted') {
        if (event.targetUserId && normCircleUserId(event.targetUserId) !== selfCircleIdNorm) return;
        Alert.alert(labels.hostAction, labels.hostMutedYou);
        return;
      }
      if (event.type === 'kicked') {
        if (event.targetUserId && normCircleUserId(event.targetUserId) !== selfCircleIdNorm) return;
        Alert.alert(labels.removed, labels.removedBody);
        onForceLeave();
        return;
      }
      Alert.alert(labels.ended, labels.endedBody);
      onForceLeave();
    });
    return off;
  }, [labels, onForceLeave, selfCircleIdNorm, selfUserId, signalingRoomId]);

  const endRoomAsHost = useCallback(() => {
    if (!selfUserId || !moderationRoomId || endingRoom) return;
    Alert.alert(labels.endRoom, labels.endConfirm, [
      { text: labels.cancel, style: 'cancel' },
      {
        text: labels.end,
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setEndingRoom(true);
            try {
              await hostVoiceRoomActionApi(selfUserId, moderationRoomId, 'end', {
                kind: mode === 'video' ? 'video' : 'voice',
              });
            } catch (e) {
              Alert.alert(labels.actionFailed, e instanceof Error ? e.message : String(e));
            } finally {
              setEndingRoom(false);
            }
          })();
        },
      },
    ]);
  }, [endingRoom, labels, mode, moderationRoomId, selfUserId]);

  return {
    labels,
    canModerate,
    endingRoom,
    endRoomAsHost,
  };
}

export type { VoiceRoomChromeLabels };
