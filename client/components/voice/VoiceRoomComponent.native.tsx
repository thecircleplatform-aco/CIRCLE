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
import { hostVoiceRoomActionApi } from '../../lib/circleSpacesApi';
import { subscribeVoiceModerationEvents } from '../../lib/voiceRoomSignaling';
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
  userId?: string;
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

function normCircleUserId(s: string | null | undefined): string {
  return typeof s === 'string' ? s.trim().toLowerCase() : '';
}

function participantCircleUserId(p: ParticipantLike): string {
  const raw = [p.userId, p.name, p.id].find((x) => typeof x === 'string' && x.trim());
  return typeof raw === 'string' ? raw.trim() : '';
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
  selfUserId,
  hostUserId,
  mode = 'voice',
}: {
  onLeave: () => void;
  meetingId: string;
  signalingRoomId: string;
  circleId?: string | null;
  inviteLocaleZh?: boolean;
  selfUserId?: string | null;
  hostUserId?: string | null;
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
  const [hostBusyUserId, setHostBusyUserId] = useState<string | null>(null);
  const [endingRoom, setEndingRoom] = useState(false);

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
  const selfCircleIdNorm = normCircleUserId(selfUserId);
  const hostCircleIdNorm = normCircleUserId(hostUserId);
  const canModerate = Boolean(
    selfCircleIdNorm &&
      hostCircleIdNorm &&
      selfCircleIdNorm === hostCircleIdNorm &&
      signalingRoomId &&
      !String(signalingRoomId).startsWith('rtv:')
  );
  const moderationRoomId = canModerate ? String(signalingRoomId) : '';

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

  useEffect(() => {
    if (!selfUserId) return;
    const forceLeave = async () => {
      try {
        await meeting?.leaveRoom?.();
      } finally {
        onLeave();
      }
    };
    const off = subscribeVoiceModerationEvents(selfUserId, (event) => {
      if (event.roomId !== signalingRoomId) return;
      if (event.type === 'host_muted') {
        if (event.targetUserId && normCircleUserId(event.targetUserId) !== selfCircleIdNorm) return;
        if (!meeting) return;
        void (async () => {
          try {
            await meeting.self.disableAudio?.();
          } catch {
            /* */
          }
        })();
        Alert.alert(inviteLocaleZh ? '主持人操作' : 'Host action', inviteLocaleZh ? '主持人已将你静音。' : 'The host muted your mic.');
        return;
      }
      if (event.type === 'kicked') {
        if (event.targetUserId && normCircleUserId(event.targetUserId) !== selfCircleIdNorm) return;
        Alert.alert(inviteLocaleZh ? '已移出房间' : 'Removed from room', inviteLocaleZh ? '主持人已将你移出该房间。' : 'The host removed you from this room.');
        void forceLeave();
        return;
      }
      Alert.alert(inviteLocaleZh ? '房间已结束' : 'Room ended', inviteLocaleZh ? '主持人已结束该房间。' : 'The host ended this room.');
      void forceLeave();
    });
    return off;
  }, [inviteLocaleZh, meeting, onLeave, selfCircleIdNorm, selfUserId, signalingRoomId]);

  const runHostAction = useCallback(
    async (action: 'mute' | 'remove', targetUserId: string) => {
      if (!selfUserId || !moderationRoomId) return;
      setHostBusyUserId(targetUserId);
      try {
        await hostVoiceRoomActionApi(selfUserId, moderationRoomId, action, {
          kind: isVideoMode ? 'video' : 'voice',
          targetUserId,
        });
      } catch (e) {
        Alert.alert(inviteLocaleZh ? '操作失败' : 'Action failed', e instanceof Error ? e.message : String(e));
      } finally {
        setHostBusyUserId(null);
      }
    },
    [inviteLocaleZh, isVideoMode, moderationRoomId, selfUserId]
  );

  const endRoomAsHost = useCallback(async () => {
    if (!selfUserId || !moderationRoomId || endingRoom) return;
    Alert.alert(inviteLocaleZh ? '结束房间' : 'End room', inviteLocaleZh ? '确定结束该房间并让所有成员退出吗？' : 'End this room for everyone?', [
      { text: inviteLocaleZh ? '取消' : 'Cancel', style: 'cancel' },
      {
        text: inviteLocaleZh ? '结束' : 'End',
        style: 'destructive',
        onPress: () => {
          void (async () => {
            setEndingRoom(true);
            try {
              await hostVoiceRoomActionApi(selfUserId, moderationRoomId, 'end', {
                kind: isVideoMode ? 'video' : 'voice',
              });
            } catch (e) {
              Alert.alert(inviteLocaleZh ? '操作失败' : 'Action failed', e instanceof Error ? e.message : String(e));
            } finally {
              setEndingRoom(false);
            }
          })();
        },
      },
    ]);
  }, [endingRoom, inviteLocaleZh, isVideoMode, moderationRoomId, selfUserId]);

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

      <View style={[styles.stageCard, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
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
      </View>

      {canModerate ? (
        <View style={[styles.hostPanel, { borderColor: theme.borderSubtle, backgroundColor: theme.surface2 }]}>
          <Text style={[styles.hostPanelTitle, { color: theme.roomsTitle }]}>
            {inviteLocaleZh ? '主持人控制' : 'Host controls'}
          </Text>
          {others
            .map((p, i) => ({ userId: participantCircleUserId(p), key: p.id ?? p.name ?? `host-${i}`, label: (p.name || 'Guest').slice(0, 24) }))
            .filter((row) => Boolean(row.userId) && normCircleUserId(row.userId) !== selfCircleIdNorm)
            .map((row) => (
              <View key={row.key} style={styles.hostRow}>
                <Text style={[styles.hostRowLabel, { color: theme.text }]} numberOfLines={1}>
                  {row.label}
                </Text>
                <View style={styles.hostRowActions}>
                  <Pressable
                    onPress={() => void runHostAction('mute', row.userId)}
                    disabled={hostBusyUserId === row.userId || endingRoom}
                    style={({ pressed }) => [
                      styles.hostBtn,
                      { borderColor: theme.border, backgroundColor: theme.surface },
                      (hostBusyUserId === row.userId || endingRoom) && { opacity: 0.55 },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.hostBtnText, { color: theme.textSecondary }]}>{inviteLocaleZh ? '静音' : 'Mute'}</Text>
                  </Pressable>
                  <Pressable
                    onPress={() => void runHostAction('remove', row.userId)}
                    disabled={hostBusyUserId === row.userId || endingRoom}
                    style={({ pressed }) => [
                      styles.hostBtn,
                      { borderColor: 'rgba(220,38,38,0.35)', backgroundColor: 'rgba(220,38,38,0.12)' },
                      (hostBusyUserId === row.userId || endingRoom) && { opacity: 0.55 },
                      pressed && styles.pressed,
                    ]}
                  >
                    <Text style={[styles.hostBtnText, { color: '#b91c1c' }]}>{inviteLocaleZh ? '移出' : 'Remove'}</Text>
                  </Pressable>
                </View>
              </View>
            ))}
          {others.filter((p) => {
            const id = participantCircleUserId(p);
            return Boolean(id) && normCircleUserId(id) !== selfCircleIdNorm;
          }).length === 0 ? (
            <Text style={[styles.hostEmptyText, { color: theme.textSecondary }]}>
              {inviteLocaleZh ? '暂无可管理成员。' : 'No participants to moderate yet.'}
            </Text>
          ) : null}
          <Pressable
            onPress={() => void endRoomAsHost()}
            disabled={endingRoom}
            style={({ pressed }) => [styles.hostEndBtn, endingRoom && { opacity: 0.6 }, pressed && styles.pressed]}
          >
            <Text style={styles.hostEndBtnText}>{inviteLocaleZh ? '结束房间' : 'End room'}</Text>
          </Pressable>
        </View>
      ) : null}

      <View style={[styles.toolbar, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
        <Pressable
          accessibilityLabel={muted ? (inviteLocaleZh ? '取消静音' : 'Unmute') : inviteLocaleZh ? '静音' : 'Mute'}
          style={({ pressed }) => [
            styles.toolCircle,
            muted
              ? { backgroundColor: 'rgba(37, 99, 235, 0.16)', borderColor: 'rgba(37, 99, 235, 0.4)' }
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
                ? { backgroundColor: 'rgba(100, 116, 139, 0.2)', borderColor: 'rgba(100, 116, 139, 0.45)' }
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

      <View style={[styles.liveChatWrap, { borderColor: theme.borderSubtle, backgroundColor: theme.surface }]}>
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
  selfUserId,
  hostUserId,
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
              selfUserId={selfUserId}
              hostUserId={hostUserId}
              mode={roomMode}
            />
          </RealtimeKitProvider>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 12 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    marginBottom: 8,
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
  title: { fontSize: 30, fontWeight: '900', letterSpacing: -0.5 },
  sub: { marginTop: 2, fontSize: 13, lineHeight: 17 },
  hint: { marginTop: 12, textAlign: 'center', fontSize: 14 },
  stageCard: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 8,
    marginTop: 4,
  },
  videoRow: { gap: 10, paddingVertical: 6, alignItems: 'center', marginBottom: 6 },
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
  avatars: { gap: 10, paddingTop: 4, paddingBottom: 6, alignItems: 'center' },
  hostPanel: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 10,
    marginTop: 10,
  },
  hostEmptyText: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  hostPanelTitle: { fontSize: 14, fontWeight: '800' },
  hostRow: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 34 },
  hostRowLabel: { flex: 1, fontSize: 12, fontWeight: '700' },
  hostRowActions: { flexDirection: 'row', gap: 6 },
  hostBtn: {
    minHeight: 28,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hostBtnText: { fontSize: 11, fontWeight: '800' },
  hostEndBtn: {
    marginTop: 4,
    minHeight: 34,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#dc2626',
  },
  hostEndBtnText: { color: '#fff', fontWeight: '800', fontSize: 12 },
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
    marginTop: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    paddingTop: 4,
    overflow: 'hidden',
  },
  toolbar: {
    flexShrink: 0,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
    paddingTop: 14,
    paddingBottom: 6,
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 24,
    maxWidth: 440,
    alignSelf: 'center',
    width: '100%',
    paddingHorizontal: 10,
  },
  toolCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolCircleSm: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolCircleLeave: {
    width: 54,
    height: 54,
    borderRadius: 27,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(185, 28, 28, 0.95)',
    borderWidth: 1,
    borderColor: 'rgba(248, 113, 113, 0.35)',
    marginLeft: 4,
  },
});
