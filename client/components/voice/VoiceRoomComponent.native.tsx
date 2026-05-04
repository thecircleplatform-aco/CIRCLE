/**
 * RealtimeKit room (Cloudflare) — **audio + video** over WebRTC SFU.
 *
 * Native: `cd client && npx expo install @cloudflare/realtimekit-react-native @cloudflare/react-native-webrtc`
 * Rebuild dev client (`npx expo run:android` / `run:ios`).
 *
 * Env: `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` → Worker origin (see `app.config.js` `extra.realtimeVoiceWorkerUrl`).
 * Cloudflare RealtimeKit **preset** must allow camera + mic (not audio-only); name matches Worker `REALTIMEKIT_PRESET_NAME`.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { ChevronLeft, Link2, Mic, MicOff, PhoneOff, Share2, Video, VideoOff } from 'lucide-react-native';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MediaStream, type MediaStreamTrack, RTCView } from '@cloudflare/react-native-webrtc';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitMeeting,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react-native';

import { TiledChatPattern } from '../TiledChatPattern';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { buildVoiceRoomInviteUrl } from '../../lib/voiceRoomInviteUrl';
import type { VoiceRoomComponentProps } from './VoiceRoomTypes';
import VoiceRoomLiveChat from './VoiceRoomLiveChat';

const CHAT_DOODLE_DARK_ASSET = require('../../assets/screen-backgrounds/chatdoodle-dark.svg');

export type { VoiceRoomComponentProps } from './VoiceRoomTypes';

type MeetingLike = {
  joinRoom: () => Promise<void>;
  leaveRoom: () => Promise<void>;
  self: {
    roomJoined: boolean;
    audioEnabled?: boolean;
    videoEnabled?: boolean;
    screenShareEnabled?: boolean;
    disableAudio?: () => Promise<void> | void;
    enableAudio?: () => Promise<void> | void;
    disableVideo?: () => Promise<void> | void;
    enableVideo?: () => Promise<void> | void;
    disableScreenShare?: () => Promise<void> | void;
    videoTrack?: MediaStreamTrack;
    screenShareTracks?: { video?: MediaStreamTrack };
    on: (ev: string, fn: (...args: unknown[]) => void) => void;
    off?: (ev: string, fn: (...args: unknown[]) => void) => void;
  };
  participants: {
    joined: {
      toArray?: () => ParticipantLike[];
      forEach?: (cb: (p: ParticipantLike) => void) => void;
    };
  };
};

type ParticipantLike = {
  id?: string;
  name?: string;
  picture?: string;
  audioEnabled?: boolean;
  videoEnabled?: boolean;
  videoTrack?: MediaStreamTrack;
  screenShareEnabled?: boolean;
  screenShareTracks?: { video?: MediaStreamTrack };
};

function participantsToArray(joined: MeetingLike['participants']['joined'] | undefined): ParticipantLike[] {
  if (!joined) return [];
  if (typeof joined.toArray === 'function') return joined.toArray();
  const out: ParticipantLike[] = [];
  if (typeof joined.forEach === 'function') {
    joined.forEach((p) => out.push(p));
  }
  return out;
}

function participantVideoOrScreenTrack(p: ParticipantLike): MediaStreamTrack | undefined {
  if (p.screenShareEnabled && p.screenShareTracks?.video) return p.screenShareTracks.video;
  if (p.videoEnabled && p.videoTrack) return p.videoTrack;
  return undefined;
}

function selfVideoOrScreenTrack(self: MeetingLike['self']): MediaStreamTrack | undefined {
  if (self.screenShareEnabled && self.screenShareTracks?.video) return self.screenShareTracks.video;
  if (self.videoEnabled && self.videoTrack) return self.videoTrack;
  return undefined;
}

function useStreamUrl(track: MediaStreamTrack | null | undefined, enabled: boolean): string | null {
  return useMemo(() => {
    if (!enabled || !track) return null;
    try {
      return new MediaStream([track]).toURL();
    } catch {
      return null;
    }
  }, [track, enabled]);
}

function VideoTile({
  streamUrl,
  label,
  mirror,
}: {
  streamUrl: string | null;
  label: string;
  mirror?: boolean;
}) {
  const { theme } = useShellTheme();
  const scrim = theme.mode === 'dark' ? 'rgba(15, 23, 42, 0.78)' : 'rgba(248, 250, 252, 0.92)';
  if (!streamUrl) return null;
  return (
    <View style={[styles.videoTile, { borderColor: theme.border, backgroundColor: theme.surface }]}>
      <RTCView streamURL={streamUrl} objectFit="cover" mirror={Boolean(mirror)} style={StyleSheet.absoluteFillObject} />
      <View style={[styles.videoLabelWrap, { backgroundColor: scrim }]}>
        <Text style={[styles.videoLabel, { color: theme.roomsTitle }]} numberOfLines={1}>
          {label}
        </Text>
      </View>
    </View>
  );
}

function RemoteParticipantVideo({ participant }: { participant: ParticipantLike }) {
  const track = participantVideoOrScreenTrack(participant);
  const url = useStreamUrl(track, Boolean(track));
  return <VideoTile streamUrl={url} label={(participant.name || '?').slice(0, 18)} />;
}

function VoiceRoomChrome({
  onLeave,
  meetingId,
  signalingRoomId,
  circleId,
  inviteLocaleZh,
  mode = 'voice',
}: {
  onLeave: () => void;
  meetingId: string;
  signalingRoomId: string;
  circleId?: string | null;
  inviteLocaleZh?: boolean;
  mode?: 'voice' | 'video';
}) {
  const isVideoMode = mode === 'video';
  const { theme } = useShellTheme();
  const { meeting: meetingUnknown } = useRealtimeKitMeeting();
  const meeting = meetingUnknown as unknown as MeetingLike | null;
  const roomJoined = useRealtimeKitSelector((m) => (m as unknown as MeetingLike).self.roomJoined);
  const joinedMap = useRealtimeKitSelector((m) => (m as unknown as MeetingLike).participants.joined);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);

  useEffect(() => {
    if (!meeting || roomJoined) return;
    void meeting.joinRoom();
  }, [meeting, roomJoined]);

  useEffect(() => {
    if (!meeting || !roomJoined || isVideoMode) return;
    void (async () => {
      try {
        await meeting.self.disableScreenShare?.();
        await meeting.self.disableVideo?.();
      } catch {
        /* */
      }
    })();
  }, [meeting, roomJoined, isVideoMode]);

  useEffect(() => {
    if (!meeting) return;
    const syncAudio = () => setMuted(!meeting.self.audioEnabled);
    const syncVideo = () => {
      const camOff = !meeting.self.videoEnabled;
      const ssOff = !meeting.self.screenShareEnabled;
      setCameraOff(camOff && ssOff);
      if (!isVideoMode) {
        try {
          if (meeting.self.screenShareEnabled) void meeting.self.disableScreenShare?.();
          if (meeting.self.videoEnabled) void meeting.self.disableVideo?.();
        } catch {
          /* */
        }
      }
    };
    meeting.self.on('audioUpdate', syncAudio);
    meeting.self.on('videoUpdate', syncVideo);
    try {
      meeting.self.on('screenShareUpdate', syncVideo);
    } catch {
      /* */
    }
    syncAudio();
    syncVideo();
    return () => {
      meeting.self.off?.('audioUpdate', syncAudio);
      meeting.self.off?.('videoUpdate', syncVideo);
      meeting.self.off?.('screenShareUpdate', syncVideo);
    };
  }, [meeting, isVideoMode]);

  const others = useMemo(() => participantsToArray(joinedMap), [joinedMap]);

  const inviteUrl = useMemo(() => buildVoiceRoomInviteUrl(meetingId, circleId ?? null), [meetingId, circleId]);

  const labels = useMemo(
    () =>
      inviteLocaleZh
        ? {
            copy: '复制链接',
            share: '分享',
            copiedTitle: '已复制',
            copiedBody: '邀请链接已复制到剪贴板。',
          }
        : {
            copy: 'Copy link',
            share: 'Share',
            copiedTitle: 'Copied',
            copiedBody: 'Invite link copied to clipboard.',
          },
    [inviteLocaleZh]
  );

  const onCopyInvite = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(inviteUrl);
      Alert.alert(labels.copiedTitle, labels.copiedBody);
    } catch (e) {
      console.warn('[VoiceRoom] copy invite', e);
    }
  }, [inviteUrl, labels.copiedBody, labels.copiedTitle]);

  const onShareInvite = useCallback(async () => {
    const message = inviteLocaleZh
      ? `加入 Circle 语音房：\n${inviteUrl}`
      : `Join this Circle voice room:\n${inviteUrl}`;
    try {
      await Share.share(
        Platform.OS === 'ios'
          ? { message, url: inviteUrl }
          : { message, title: inviteLocaleZh ? 'Circle 语音' : 'Circle voice' }
      );
    } catch (e: unknown) {
      const code = typeof e === 'object' && e && 'message' in e ? String((e as { message?: string }).message) : '';
      if (code.includes('cancel') || code.includes('Cancel')) return;
      try {
        await Clipboard.setStringAsync(inviteUrl);
        Alert.alert(labels.copiedTitle, labels.copiedBody);
      } catch {
        /* */
      }
    }
  }, [inviteLocaleZh, inviteUrl, labels.copiedBody, labels.copiedTitle]);

  const selfVideoUrl = useStreamUrl(
    meeting?.self ? selfVideoOrScreenTrack(meeting.self) : undefined,
    Boolean(meeting?.self && selfVideoOrScreenTrack(meeting.self))
  );

  const toggleMute = useCallback(async () => {
    if (!meeting) return;
    try {
      if (meeting.self.audioEnabled) {
        await meeting.self.disableAudio?.();
      } else {
        await meeting.self.enableAudio?.();
      }
    } catch (e) {
      console.warn('[VoiceRoom] toggle mute', e);
    }
  }, [meeting]);

  const toggleVideo = useCallback(async () => {
    if (!meeting) return;
    try {
      if (meeting.self.videoEnabled) {
        await meeting.self.disableVideo?.();
      } else {
        await meeting.self.enableVideo?.();
      }
    } catch (e) {
      console.warn('[VoiceRoom] toggle video', e);
    }
  }, [meeting]);

  const leave = useCallback(async () => {
    if (!meeting) return;
    try {
      await meeting.leaveRoom();
    } finally {
      onLeave();
    }
  }, [meeting, onLeave]);

  if (!meeting || !roomJoined) {
    return (
      <View style={[styles.center, { backgroundColor: 'transparent' }]}>
        <ActivityIndicator color={theme.accent} />
        <Text style={[styles.hint, { color: theme.textSecondary }]}>Connecting…</Text>
      </View>
    );
  }

  const iconPrimary = theme.roomsTitle;
  const iconMutedAccent = theme.mode === 'dark' ? 'rgba(251, 191, 36, 0.95)' : 'rgba(180, 83, 9, 0.95)';

  return (
    <View style={[styles.root, { backgroundColor: 'transparent' }]}>
      <View style={styles.headerRow}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={inviteLocaleZh ? '返回并离开通话' : 'Back and leave call'}
          hitSlop={10}
          onPress={() => void leave()}
          style={({ pressed }) => [styles.backBtn, { backgroundColor: theme.surface2 }, pressed && styles.pressed]}
        >
          <ChevronLeft size={22} color={iconPrimary} strokeWidth={2.4} />
        </Pressable>
        <View style={styles.headerTextCol}>
          <Text style={[styles.title, { color: theme.roomsTitle }]}>
            {isVideoMode
              ? inviteLocaleZh
                ? '视频房'
                : 'Video room'
              : inviteLocaleZh
                ? '语音房'
                : 'Voice room'}
          </Text>
          <Text style={[styles.sub, { color: theme.roomsSub }]}>
            {others.length + 1} in call
            {others.length === 0
              ? inviteLocaleZh
                ? ' · 使用下方链接邀请，或从「房间」加入'
                : ' · use invite link below or join from Rooms'
              : ''}
          </Text>
        </View>
      </View>

      {isVideoMode ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.videoRow}>
          <VideoTile streamUrl={selfVideoUrl} label="You" mirror />
          {others.map((p, i) => (
            <RemoteParticipantVideo key={p.id ?? p.name ?? `pv-${i}`} participant={p} />
          ))}
        </ScrollView>
      ) : null}

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.avatars}>
        <View
          style={[
            styles.avatar,
            styles.avatarSelf,
            { borderColor: theme.accent, backgroundColor: theme.surface2 },
          ]}
        >
          <Text style={[styles.avatarLetter, { color: theme.roomsTitle }]}>You</Text>
          {muted ? <View style={styles.mutedBadge} /> : null}
          {isVideoMode && cameraOff ? <View style={styles.camOffBadge} /> : null}
        </View>
        {others.map((p, i) => (
          <View
            key={p.id ?? p.name ?? `participant-${i}`}
            style={[styles.avatar, { backgroundColor: theme.surface2, borderColor: theme.border }]}
          >
            {p.picture ? (
              <Image source={{ uri: p.picture }} style={styles.avatarImg} />
            ) : (
              <Text style={[styles.avatarLetter, { color: theme.roomsTitle }]}>
                {(p.name || '?').slice(0, 2).toUpperCase()}
              </Text>
            )}
            {p.audioEnabled === false ? <View style={styles.mutedBadge} /> : null}
            {isVideoMode && p.videoEnabled === false ? <View style={styles.camOffBadge} /> : null}
          </View>
        ))}
      </ScrollView>

      <View style={[styles.toolbar, { borderTopColor: theme.borderSubtle }]}>
        <Pressable
          accessibilityLabel={muted ? (inviteLocaleZh ? '取消静音' : 'Unmute') : inviteLocaleZh ? '静音' : 'Mute'}
          style={({ pressed }) => [
            styles.toolCircle,
            muted
              ? { backgroundColor: 'rgba(245, 158, 11, 0.2)', borderColor: 'rgba(245, 158, 11, 0.45)' }
              : { backgroundColor: theme.surface2, borderColor: theme.border },
            pressed && styles.pressed,
          ]}
          onPress={() => void toggleMute()}
        >
          {muted ? (
            <MicOff size={22} color={iconMutedAccent} strokeWidth={2.25} />
          ) : (
            <Mic size={22} color={iconPrimary} strokeWidth={2.25} />
          )}
        </Pressable>
        {isVideoMode ? (
          <Pressable
            accessibilityLabel={
              cameraOff
                ? inviteLocaleZh
                  ? '打开摄像头'
                  : 'Turn camera on'
                : inviteLocaleZh
                  ? '关闭摄像头'
                  : 'Turn camera off'
            }
            style={({ pressed }) => [
              styles.toolCircle,
              cameraOff
                ? { backgroundColor: 'rgba(100, 116, 139, 0.35)', borderColor: 'rgba(100, 116, 139, 0.55)' }
                : { backgroundColor: theme.surface2, borderColor: theme.border },
              pressed && styles.pressed,
            ]}
            onPress={() => void toggleVideo()}
          >
            {cameraOff ? (
              <VideoOff size={22} color={theme.textSecondary} strokeWidth={2.25} />
            ) : (
              <Video size={22} color={iconPrimary} strokeWidth={2.25} />
            )}
          </Pressable>
        ) : null}
        <Pressable
          accessibilityLabel={labels.copy}
          style={({ pressed }) => [
            styles.toolCircleSm,
            { backgroundColor: theme.surface2, borderWidth: 1, borderColor: theme.border },
            pressed && styles.pressed,
          ]}
          onPress={() => void onCopyInvite()}
        >
          <Link2 size={20} color={theme.textSecondary} strokeWidth={2.25} />
        </Pressable>
        <Pressable
          accessibilityLabel={labels.share}
          style={({ pressed }) => [
            styles.toolCircleSm,
            { backgroundColor: theme.surface2, borderWidth: 1, borderColor: theme.border },
            pressed && styles.pressed,
          ]}
          onPress={() => void onShareInvite()}
        >
          <Share2 size={20} color={theme.textSecondary} strokeWidth={2.25} />
        </Pressable>
        <Pressable
          accessibilityLabel={inviteLocaleZh ? '离开通话' : 'Leave call'}
          style={({ pressed }) => [styles.toolCircleLeave, pressed && styles.pressed]}
          onPress={() => void leave()}
        >
          <PhoneOff size={22} color="#ffffff" strokeWidth={2.25} />
        </Pressable>
      </View>

      <View style={styles.liveChatWrap}>
        <VoiceRoomLiveChat signalingRoomId={signalingRoomId} inviteLocaleZh={inviteLocaleZh} />
      </View>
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
  mode: roomMode = 'voice',
}: VoiceRoomComponentProps) {
  const { theme, mode } = useShellTheme();
  const [meeting, initMeeting] = useRealtimeKitClient();
  const isVideoMode = roomMode === 'video';

  useEffect(() => {
    void initMeeting({
      authToken,
      defaults: {
        audio: true,
        video: isVideoMode,
      },
    });
  }, [authToken, initMeeting, isVideoMode]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TiledChatPattern
        baseColor={theme.bg}
        tileAssetModule={mode === 'dark' ? CHAT_DOODLE_DARK_ASSET : undefined}
      />
      <View style={{ flex: 1, backgroundColor: 'transparent' }}>
        {!meeting ? (
          <View style={[styles.center, { backgroundColor: 'transparent' }]}>
            <ActivityIndicator color={theme.accent} />
            <Text style={[styles.hint, { color: theme.textSecondary }]}>
              {isVideoMode ? 'Preparing camera and mic…' : 'Preparing microphone…'}
            </Text>
          </View>
        ) : (
          <RealtimeKitProvider value={meeting}>
            <VoiceRoomChrome
              onLeave={onLeave}
              meetingId={meetingId}
              signalingRoomId={signalingRoomId}
              circleId={circleId}
              inviteLocaleZh={inviteLocaleZh}
              mode={roomMode}
            />
          </RealtimeKitProvider>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 16 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 10,
    paddingRight: 4,
  },
  backBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(148, 163, 184, 0.25)',
  },
  headerTextCol: { flex: 1, minWidth: 0 },
  pressed: { opacity: 0.88 },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
  title: { fontSize: 20, fontWeight: '800' },
  sub: { marginTop: 4, fontSize: 13, lineHeight: 18 },
  hint: { marginTop: 12, textAlign: 'center', fontSize: 14 },
  videoRow: { gap: 10, paddingVertical: 8, alignItems: 'center', marginBottom: 8 },
  videoTile: {
    width: 120,
    height: 160,
    borderRadius: 8,
    overflow: 'hidden',
    borderWidth: 1,
  },
  videoLabelWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    paddingVertical: 4,
    paddingHorizontal: 6,
  },
  videoLabel: { fontSize: 11, fontWeight: '700' },
  avatars: { gap: 12, paddingVertical: 8, alignItems: 'center' },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 4,
    overflow: 'hidden',
  },
  avatarSelf: { borderWidth: 2 },
  avatarImg: { width: 56, height: 56, borderRadius: 28 },
  avatarLetter: { fontWeight: '800', fontSize: 12 },
  mutedBadge: {
    position: 'absolute',
    bottom: 2,
    right: 2,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#ef4444',
  },
  camOffBadge: {
    position: 'absolute',
    top: 2,
    right: 2,
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: '#64748b',
  },
  liveChatWrap: {
    flex: 1,
    minHeight: 160,
    marginTop: 4,
  },
  toolbar: {
    flexShrink: 0,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginTop: 14,
    paddingTop: 14,
    paddingBottom: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
    maxWidth: 440,
    alignSelf: 'center',
    width: '100%',
  },
  toolCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolCircleSm: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolCircleLeave: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(185, 28, 28, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    marginLeft: 4,
  },
});
