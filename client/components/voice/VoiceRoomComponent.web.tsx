/**
 * Web voice/video room — powered by Cloudflare RealtimeKit's prebuilt
 * `<RtkMeeting>` component (Zoom-class: gallery + active-speaker + pin,
 * device picker, screen share, raise hand, reactions, in-call chat,
 * participants panel, connection-quality, recording controls — all driven
 * by the RealtimeKit preset).
 *
 * Circle-specific extras layered on top:
 *   - Slim top strip with back + invite (copy link) + host "End for everyone".
 *   - Subscribes to the Circle Socket.IO `/voice` namespace for host-mute / kick /
 *     room-ended broadcasts so server-side moderation still force-leaves the call.
 *
 * Native (iOS/Android) continues to use `VoiceRoomComponent.native.tsx`.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as Clipboard from 'expo-clipboard';
import { ChevronLeft, Link2, PhoneOff, Share2 } from 'lucide-react-native';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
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
import { hostVoiceRoomActionApi } from '../../lib/circleSpacesApi';
import { subscribeVoiceModerationEvents } from '../../lib/voiceRoomSignaling';
import { buildVoiceRoomInviteUrl } from '../../lib/voiceRoomInviteUrl';
import type { VoiceRoomComponentProps } from './VoiceRoomTypes';

const CHAT_DOODLE_DARK_ASSET = require('../../assets/screen-backgrounds/chatdoodle-dark.svg');

export type { VoiceRoomComponentProps } from './VoiceRoomTypes';

type MeetingLike = {
  leaveRoom: () => Promise<void>;
  self: { roomJoined: boolean };
};

function normCircleUserId(s: string | null | undefined): string {
  return typeof s === 'string' ? s.trim().toLowerCase() : '';
}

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
  const { theme } = useShellTheme();
  const roomJoined = useRealtimeKitSelector(
    (m) => (m as unknown as MeetingLike).self.roomJoined
  );
  const wasJoined = React.useRef(false);
  const meetingRef = useRealtimeKitSelector((m) => m) as unknown as MeetingLike | null;

  // Auto-close when RealtimeKit's built-in leave button or host-end takes the user out.
  useEffect(() => {
    if (roomJoined) wasJoined.current = true;
    if (wasJoined.current && !roomJoined) onLeave();
  }, [roomJoined, onLeave]);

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

  const inviteUrl = useMemo(
    () => buildVoiceRoomInviteUrl(meetingId, circleId ?? null),
    [meetingId, circleId]
  );

  const [endingRoom, setEndingRoom] = useState(false);

  const labels = useMemo(
    () =>
      inviteLocaleZh
        ? {
            voice: '语音房',
            video: '视频房',
            copy: '复制链接',
            share: '分享',
            copied: '已复制',
            copiedBody: '邀请链接已复制到剪贴板。',
            leave: '离开通话',
            endRoom: '结束房间',
            endConfirm: '确定结束该房间并让所有成员退出吗？',
            cancel: '取消',
            end: '结束',
            actionFailed: '操作失败',
            hostAction: '主持人操作',
            hostMutedYou: '主持人已将你静音。',
            removed: '已移出房间',
            removedBody: '主持人已将你移出该房间。',
            ended: '房间已结束',
            endedBody: '主持人已结束该房间。',
          }
        : {
            voice: 'Voice room',
            video: 'Video room',
            copy: 'Copy link',
            share: 'Share',
            copied: 'Copied',
            copiedBody: 'Invite link copied to clipboard.',
            leave: 'Leave call',
            endRoom: 'End for everyone',
            endConfirm: 'End this room for everyone?',
            cancel: 'Cancel',
            end: 'End',
            actionFailed: 'Action failed',
            hostAction: 'Host action',
            hostMutedYou: 'The host muted your mic.',
            removed: 'Removed from room',
            removedBody: 'The host removed you from this room.',
            ended: 'Room ended',
            endedBody: 'The host ended this room.',
          },
    [inviteLocaleZh]
  );

  const leave = useCallback(async () => {
    try {
      await meetingRef?.leaveRoom?.();
    } finally {
      onLeave();
    }
  }, [meetingRef, onLeave]);

  // Circle host-moderation broadcasts (mute/kick/end) forwarded via /voice namespace.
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
        void leave();
        return;
      }
      Alert.alert(labels.ended, labels.endedBody);
      void leave();
    });
    return off;
  }, [labels, leave, selfCircleIdNorm, selfUserId, signalingRoomId]);

  const onCopyInvite = useCallback(async () => {
    try {
      await Clipboard.setStringAsync(inviteUrl);
      Alert.alert(labels.copied, labels.copiedBody);
    } catch (e) {
      console.warn('[VoiceRoom web] copy invite', e);
    }
  }, [inviteUrl, labels]);

  const onShareInvite = useCallback(async () => {
    const text = inviteLocaleZh
      ? `加入 Circle 通话：\n${inviteUrl}`
      : `Join this Circle call:\n${inviteUrl}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: inviteLocaleZh ? 'Circle 通话' : 'Circle call',
          text,
          url: inviteUrl,
        });
        return;
      }
      await Clipboard.setStringAsync(inviteUrl);
      Alert.alert(labels.copied, labels.copiedBody);
    } catch (e: unknown) {
      const name =
        typeof e === 'object' && e && 'name' in e ? String((e as { name?: string }).name) : '';
      if (name === 'AbortError') return;
      try {
        await Clipboard.setStringAsync(inviteUrl);
        Alert.alert(labels.copied, labels.copiedBody);
      } catch {
        /* */
      }
    }
  }, [inviteLocaleZh, inviteUrl, labels]);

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

  const iconPrimary = theme.roomsTitle;

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labels.leave}
          onPress={() => void leave()}
          hitSlop={8}
          style={({ pressed }) => [
            styles.topBtn,
            { backgroundColor: theme.surface2, borderColor: theme.border },
            pressed && styles.pressed,
          ]}
        >
          <ChevronLeft size={18} color={iconPrimary} strokeWidth={2.4} />
        </Pressable>
        <Text style={[styles.topTitle, { color: theme.roomsTitle }]} numberOfLines={1}>
          {mode === 'video' ? labels.video : labels.voice}
        </Text>
        <View style={{ flex: 1 }} />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labels.copy}
          onPress={() => void onCopyInvite()}
          hitSlop={8}
          style={({ pressed }) => [
            styles.topBtn,
            { backgroundColor: theme.surface2, borderColor: theme.border },
            pressed && styles.pressed,
          ]}
        >
          <Link2 size={16} color={theme.textSecondary} strokeWidth={2.4} />
        </Pressable>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={labels.share}
          onPress={() => void onShareInvite()}
          hitSlop={8}
          style={({ pressed }) => [
            styles.topBtn,
            { backgroundColor: theme.surface2, borderColor: theme.border },
            pressed && styles.pressed,
          ]}
        >
          <Share2 size={16} color={theme.textSecondary} strokeWidth={2.4} />
        </Pressable>
        {canModerate ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={labels.endRoom}
            onPress={endRoomAsHost}
            disabled={endingRoom}
            hitSlop={8}
            style={({ pressed }) => [
              styles.topEndBtn,
              endingRoom && { opacity: 0.55 },
              pressed && styles.pressed,
            ]}
          >
            <PhoneOff size={14} color="#ffffff" strokeWidth={2.5} />
            <Text style={styles.topEndBtnText}>{labels.endRoom}</Text>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.meetingWrap}>
        {/* RealtimeKit prebuilt Zoom-class UI — drives all in-call media controls. */}
        <RtkMeeting
          showSetupScreen={false}
          mode="fill"
          loadConfigFromPreset
          applyDesignSystem
          leaveOnUnmount
          style={{ width: '100%', height: '100%' }}
        />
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
  const [meeting, initClient] = useRealtimeKitClient({ resetOnLeave: true });
  const effectiveMode: 'voice' | 'video' = roomMode === 'video' ? 'video' : 'voice';
  const isVideoMode = effectiveMode === 'video';

  useEffect(() => {
    void initClient({
      authToken,
      defaults: {
        audio: true,
        video: isVideoMode,
      },
    });
  }, [authToken, initClient, isVideoMode]);

  return (
    <View style={{ flex: 1, backgroundColor: theme.bg }}>
      <TiledChatPattern
        baseColor={theme.bg}
        tileAssetModule={mode === 'dark' ? CHAT_DOODLE_DARK_ASSET : undefined}
      />
      <View style={{ flex: 1, backgroundColor: 'transparent' }}>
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
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  topTitle: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
    marginLeft: 2,
  },
  topBtn: {
    width: 32,
    height: 32,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topEndBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#dc2626',
  },
  topEndBtnText: {
    color: '#ffffff',
    fontWeight: '800',
    fontSize: 12,
  },
  meetingWrap: {
    flex: 1,
    minHeight: 0,
    borderRadius: 14,
    overflow: 'hidden',
    backgroundColor: '#0b1220',
    ...Platform.select({
      web: {
        // react-native-web sets minHeight:0 inconsistently on flex children; ensure RtkMeeting can fill.
        display: 'flex',
      },
      default: {},
    }),
  },
  pressed: { opacity: 0.82 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  hint: { marginTop: 8, fontSize: 13 },
});
