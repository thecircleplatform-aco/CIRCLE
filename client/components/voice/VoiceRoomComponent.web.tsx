/**
 * Web voice/video room — Cloudflare RealtimeKit `<RtkMeeting>` (Zoom-class UI).
 * Circle chrome: top bar, moderation, collapsible Socket.IO live chat.
 */
import React, { useCallback, useEffect } from 'react';
import {
  ActivityIndicator,
  Platform,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react';
import { RtkMeeting } from '@cloudflare/realtimekit-react-ui';

import { TiledChatPattern } from '../TiledChatPattern';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import MediaPermissionPreflight from './MediaPermissionPreflight';
import VoiceRoomConnectionBanner from './VoiceRoomConnectionBanner';
import VoiceRoomLiveChatDrawer from './VoiceRoomLiveChatDrawer';
import VoiceRoomTopBar from './VoiceRoomTopBar';
import { useVoiceRoomBackground } from '../../hooks/useVoiceRoomBackground';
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
  leaveRoom: () => Promise<void>;
  self: { roomJoined: boolean };
};

function VoiceRoomChrome({
  onLeave,
  meetingId,
  signalingRoomId,
  circleId,
  inviteLocaleZh,
  selfUserId,
  hostUserId,
  mode,
}: {
  onLeave: () => void;
  meetingId: string;
  signalingRoomId: string;
  circleId?: string | null;
  inviteLocaleZh?: boolean;
  selfUserId?: string | null;
  hostUserId?: string | null;
  mode: 'voice' | 'video';
}) {
  const roomJoined = useRealtimeKitSelector(
    (m) => (m as unknown as MeetingLike).self.roomJoined
  );
  const wasJoined = React.useRef(false);
  const meetingRef = useRealtimeKitSelector((m) => m) as unknown as MeetingLike | null;

  const leave = useCallback(async () => {
    try {
      await meetingRef?.leaveRoom?.();
    } finally {
      onLeave();
    }
  }, [meetingRef, onLeave]);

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

  useLowDataVoiceMode(meetingRef as unknown as { self?: { disableVideo?: () => void } } | null, mode === 'video');
  useVoiceRoomBackground();

  return (
    <View style={styles.root}>
      <VoiceRoomConnectionBanner onRetry={() => void meetingRef?.leaveRoom?.()} />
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
          showSetupScreen={false}
          mode="fill"
          loadConfigFromPreset
          applyDesignSystem
          leaveOnUnmount
          style={{ width: '100%', height: '100%', flex: 1, minHeight: 0 }}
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
  const [meeting, initClient] = useRealtimeKitClient({ resetOnLeave: true });
  const [mediaReady, setMediaReady] = React.useState(false);
  const effectiveMode: 'voice' | 'video' = roomMode === 'video' ? 'video' : 'voice';
  const isVideoMode = effectiveMode === 'video';

  useEffect(() => {
    if (!mediaReady) return;
    void initClient({
      authToken,
      defaults: {
        audio: true,
        video: isVideoMode,
      },
    });
  }, [authToken, initClient, isVideoMode, mediaReady]);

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
        <RealtimeKitProvider
          value={meeting}
          fallback={
            <View style={styles.center}>
              <ActivityIndicator color={theme.accent} />
              <Text style={[styles.hint, { color: theme.textSecondary }]}>
                {isVideoMode ? 'Preparing camera and mic…' : 'Preparing microphone…'}
              </Text>
            </View>
          }
        >
          {meeting ? (
            <VoiceRoomChrome
              onLeave={onLeave}
              meetingId={meetingId}
              signalingRoomId={signalingRoomId}
              circleId={circleId}
              inviteLocaleZh={inviteLocaleZh}
              selfUserId={selfUserId}
              hostUserId={hostUserId}
              mode={effectiveMode}
            />
          ) : null}
        </RealtimeKitProvider>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'column',
    paddingHorizontal: 8,
    paddingTop: 8,
    paddingBottom: 8,
    gap: 8,
  },
  meetingWrap: {
    flex: 1,
    minHeight: 280,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0b1220',
    ...Platform.select({
      web: {
        display: 'flex',
        flexDirection: 'column',
        minHeight: 'min(72vh, 720px)',
      },
      default: {},
    }),
  },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hint: { marginTop: 8, fontSize: 13 },
});
