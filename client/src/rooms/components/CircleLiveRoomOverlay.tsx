import React, { useEffect } from 'react';
import { Modal, View } from 'react-native';

import VoiceRoomComponent from '@/components/voice/VoiceRoomComponent';
import { useShellTheme } from '@/contexts/ShellThemeContext';
import { setImmersiveVoiceCall } from '@/hooks/useNavigationStore';

import { useCircleLiveRoomContext } from '../context/CircleLiveRoomContext';

/** Full-screen live room UI — mounts above any shell tab when a call is active. */
export function CircleLiveRoomOverlay() {
  const { theme } = useShellTheme();
  const {
    activeCall,
    leaveEntireCall,
    sessionUserId,
    selfProfileImageUrl,
    isZh,
    voiceSignalingRoomIdForCall,
  } = useCircleLiveRoomContext();

  useEffect(() => {
    setImmersiveVoiceCall(Boolean(activeCall));
    return () => setImmersiveVoiceCall(false);
  }, [activeCall]);

  if (!activeCall) return null;

  return (
    <Modal visible animationType="slide" presentationStyle="fullScreen" onRequestClose={() => void leaveEntireCall(activeCall)}>
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <VoiceRoomComponent
          authToken={activeCall.authToken}
          meetingId={activeCall.meetingId}
          signalingRoomId={voiceSignalingRoomIdForCall(activeCall.roomId, activeCall.meetingId)}
          circleId={activeCall.circleId}
          inviteLocaleZh={isZh}
          selfUserId={sessionUserId}
          selfProfileImageUrl={selfProfileImageUrl}
          hostUserId={activeCall.hostUserId ?? null}
          mode={activeCall.callKind === 'video' ? 'video' : 'voice'}
          onLeave={() => {
            void leaveEntireCall(activeCall);
          }}
        />
      </View>
    </Modal>
  );
}
