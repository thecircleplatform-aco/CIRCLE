/**
 * Native voice/video — Cloudflare RealtimeKit `<RtkMeeting>` (Zoom-class UI).
 * `npx expo run:android` / `run:ios` after installing `@cloudflare/realtimekit-react-native-ui`.
 */
import React, { useCallback, useEffect } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react-native';
import { RtkMeeting } from '@cloudflare/realtimekit-react-native-ui';

import { TiledChatPattern } from '../TiledChatPattern';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import MediaPermissionPreflight from './MediaPermissionPreflight';
import VoiceRoomConnectionBanner from './VoiceRoomConnectionBanner';
import VoiceRoomLiveChatDrawer from './VoiceRoomLiveChatDrawer';
import VoiceRoomTopBar from './VoiceRoomTopBar';
import { useLowDataVoiceMode } from '../../hooks/useLowDataVoiceMode';
import LiveCaptions from './LiveCaptions';
import VoiceRoomClipsDrawer from './VoiceRoomClipsDrawer';
import { playVoiceRoomChime } from '../../lib/voiceRoomSounds';
import { useVoiceRoomInvite } from './useVoiceRoomInvite';
import { useVoiceRoomModeration } from './useVoiceRoomModeration';
import type { VoiceRoomComponentProps } from './VoiceRoomTypes';

const CHAT_DOODLE_DARK_ASSET = require('../../assets/screen-backgrounds/chatdoodle-dark.svg');

export type { VoiceRoomComponentProps } from './VoiceRoomTypes';

type MeetingLike = {
  joinRoom: () => Promise<void>;
  leaveRoom: () => Promise<void>;
  self: { roomJoined: boolean };
};

function VoiceRoomChrome({
  meeting,
  onLeave,
  meetingId,
  signalingRoomId,
  circleId,
  inviteLocaleZh,
  selfUserId,
  hostUserId,
  mode,
}: {
  meeting: MeetingLike;
  onLeave: () => void;
  meetingId: string;
  signalingRoomId: string;
  circleId?: string | null;
  inviteLocaleZh?: boolean;
  selfUserId?: string | null;
  hostUserId?: string | null;
  mode: 'voice' | 'video';
}) {
  const { theme } = useShellTheme();
  const roomJoined = useRealtimeKitSelector((m) => (m as unknown as MeetingLike).self.roomJoined);
  const wasJoined = React.useRef(false);

  useEffect(() => {
    if (!meeting || roomJoined) return;
    void meeting.joinRoom();
  }, [meeting, roomJoined]);

  const leave = useCallback(async () => {
    try {
      await meeting.leaveRoom();
    } finally {
      onLeave();
    }
  }, [meeting, onLeave]);

  const { labels, canModerate, endingRoom, endRoomAsHost } = useVoiceRoomModeration({
    signalingRoomId,
    selfUserId,
    hostUserId,
    mode,
    inviteLocaleZh,
    onForceLeave: () => void leave(),
  });

  const { onCopyInvite, onShareInvite } = useVoiceRoomInvite(meetingId, circleId, labels, inviteLocaleZh);

  useEffect(() => {
    if (roomJoined && !wasJoined.current) playVoiceRoomChime('join');
    if (roomJoined) wasJoined.current = true;
    if (wasJoined.current && !roomJoined) {
      playVoiceRoomChime('leave');
      onLeave();
    }
  }, [roomJoined, onLeave]);

  useLowDataVoiceMode(meeting as unknown as { self?: { disableVideo?: () => void } }, mode === 'video');

  if (!roomJoined) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={theme.accent} />
        <Text style={[styles.hint, { color: theme.textSecondary }]}>Connecting…</Text>
      </View>
    );
  }

  return (
    <View style={styles.root}>
      <VoiceRoomConnectionBanner />
      <VoiceRoomTopBar
        mode={mode}
        labels={labels}
        onLeave={() => void leave()}
        onCopyInvite={() => void onCopyInvite()}
        onShareInvite={() => void onShareInvite()}
        canModerate={canModerate}
        onEndRoom={endRoomAsHost}
        endingRoom={endingRoom}
      />

      <View style={styles.meetingWrap}>
        <RtkMeeting
          meeting={meeting as never}
          applyDesignSystem
          showSetupScreen={false}
        />
      </View>

      <VoiceRoomLiveChatDrawer
        signalingRoomId={signalingRoomId}
        inviteLocaleZh={inviteLocaleZh}
        defaultExpanded={false}
      />
      <LiveCaptions enabled />
      <VoiceRoomClipsDrawer roomId={signalingRoomId} userId={selfUserId ?? null} />
    </View>
  );
}

export default function VoiceRoomComponent({
  authToken,
  meetingId,
  signalingRoomId,
  circleId,
  inviteLocaleZh,
  onLeave,
  selfUserId,
  hostUserId,
  mode: roomMode = 'voice',
}: VoiceRoomComponentProps) {
  const { theme, mode } = useShellTheme();
  const [meeting, initMeeting] = useRealtimeKitClient();
  const [mediaReady, setMediaReady] = React.useState(false);
  const isVideoMode = roomMode === 'video';

  useEffect(() => {
    if (!mediaReady) return;
    void initMeeting({
      authToken,
      defaults: {
        audio: true,
        video: isVideoMode,
      },
    });
  }, [authToken, initMeeting, isVideoMode, mediaReady]);

  if (!mediaReady) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <MediaPermissionPreflight wantVideo={isVideoMode} onReady={() => setMediaReady(true)} />
      </View>
    );
  }

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TiledChatPattern
        baseColor={theme.bg}
        tileAssetModule={mode === 'dark' ? CHAT_DOODLE_DARK_ASSET : undefined}
      />
      <View style={{ flex: 1, backgroundColor: 'transparent', minHeight: 0 }}>
        {!meeting ? (
          <View style={styles.center}>
            <ActivityIndicator color={theme.accent} />
            <Text style={[styles.hint, { color: theme.textSecondary }]}>
              {isVideoMode ? 'Preparing camera and mic…' : 'Preparing microphone…'}
            </Text>
          </View>
        ) : (
          <RealtimeKitProvider value={meeting}>
            <VoiceRoomChrome
              meeting={meeting as unknown as MeetingLike}
              onLeave={onLeave}
              meetingId={meetingId}
              signalingRoomId={signalingRoomId}
              circleId={circleId}
              inviteLocaleZh={inviteLocaleZh}
              selfUserId={selfUserId}
              hostUserId={hostUserId}
              mode={roomMode === 'video' ? 'video' : 'voice'}
            />
          </RealtimeKitProvider>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  meetingWrap: {
    flex: 1,
    minHeight: 0,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0b1220',
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hint: { marginTop: 8, fontSize: 13 },
});
