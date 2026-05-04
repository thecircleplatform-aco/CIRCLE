/**
 * Cloudflare RealtimeKit — **voice + video** on Expo web (browser WebRTC).
 *
 * Env: `EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL` (same as native).
 * RealtimeKit **preset** in Cloudflare must allow camera + microphone.
 */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  RealtimeKitProvider,
  useRealtimeKitClient,
  useRealtimeKitMeeting,
  useRealtimeKitSelector,
} from '@cloudflare/realtimekit-react';
import * as Clipboard from 'expo-clipboard';
import { ChevronLeft, Link2, Mic, MicOff, PhoneOff, Share2, Video, VideoOff } from 'lucide-react-native';
import {
  ActivityIndicator,
  Alert,
  Image,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';

import { TiledChatPattern } from '../TiledChatPattern';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';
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
    /** RealtimeKit user picture URL (camera-off avatar). */
    picture?: string;
    userId?: string;
    name?: string;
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

/** Camera or screen-share track — only meaningful when `mode === 'video'`. */
function participantVideoOrScreenTrack(p: ParticipantLike): MediaStreamTrack | undefined {
  const ext = p as ParticipantLike & { rawVideoTrack?: MediaStreamTrack };
  if (p.screenShareEnabled && p.screenShareTracks?.video) return p.screenShareTracks.video;
  if (p.videoEnabled && p.videoTrack) return p.videoTrack;
  if (ext.rawVideoTrack && p.videoEnabled) return ext.rawVideoTrack;
  return undefined;
}

function selfVideoOrScreenTrack(self: MeetingLike['self']): MediaStreamTrack | undefined {
  const ext = self as MeetingLike['self'] & { rawVideoTrack?: MediaStreamTrack };
  if (self.screenShareEnabled && self.screenShareTracks?.video) return self.screenShareTracks.video;
  if (self.videoEnabled && self.videoTrack) return self.videoTrack;
  if (ext.rawVideoTrack && self.videoEnabled) return ext.rawVideoTrack;
  return undefined;
}

/** Equal width/height + half-size radius = circular video / audio tiles (WebKit clips `<video>`). */
const CIRCLE_TILE_SIZE = 120;
const CIRCLE_TILE_RADIUS = CIRCLE_TILE_SIZE / 2;
const RAIL_TILE_SIZE = 96;
const RAIL_TILE_RADIUS = RAIL_TILE_SIZE / 2;
const VOICE_CALL_MAX_PARTICIPANTS = 5;
const VIDEO_CALL_MAX_PARTICIPANTS = 8;
const SELF_FOCUS_KEY = '__self__';

function voiceAvatarDisplayUri(uri: string | null | undefined): string | undefined {
  const resolved = resolveAbsoluteCircleMediaUrl(typeof uri === 'string' ? uri : null);
  return resolved ?? undefined;
}

function readIsHost(peer: unknown): boolean {
  if (!peer || typeof peer !== 'object') return false;
  return Boolean((peer as { isHost?: boolean }).isHost);
}

function peerFocusKey(p: ParticipantLike, index: number): string {
  const raw = p.id ?? p.userId;
  if (typeof raw === 'string' && raw.trim()) return `p:${raw.trim()}`;
  return `p:idx:${index}`;
}

function normCircleUserId(s: string | null | undefined): string {
  return typeof s === 'string' ? s.trim().toLowerCase() : '';
}

/** Match RealtimeKit participant to Circle `users.id` (Worker often sets this as `name`). */
function participantMatchesCircleUser(p: ParticipantLike, circleUserId: string | null | undefined): boolean {
  const want = normCircleUserId(circleUserId);
  if (!want) return false;
  const raw = [p.userId, p.name, p.id]
    .map((x) => normCircleUserId(typeof x === 'string' ? x : ''))
    .filter(Boolean);
  return raw.some((c) => c === want);
}

function selfMatchesCircleUser(self: MeetingLike['self'], circleUserId: string | null | undefined): boolean {
  const want = normCircleUserId(circleUserId);
  if (!want) return false;
  const ext = self as { userId?: string; name?: string };
  const raw = [ext.userId, ext.name].map((x) => normCircleUserId(typeof x === 'string' ? x : '')).filter(Boolean);
  return raw.some((c) => c === want);
}

function MutedMicOverlay({ size = 'md' }: { size?: 'sm' | 'md' | 'lg' }) {
  const { theme } = useShellTheme();
  const dim = size === 'lg' ? 22 : size === 'md' ? 16 : 14;
  const pad = size === 'lg' ? 8 : 6;
  return (
    <View style={styles.mutedOverlayTop} pointerEvents="none">
      <View
        style={[
          styles.mutedIconBubble,
          {
            paddingHorizontal: pad,
            paddingVertical: size === 'lg' ? 7 : 5,
            backgroundColor: theme.mode === 'dark' ? 'rgba(0,0,0,0.55)' : 'rgba(15,23,42,0.5)',
          },
        ]}
      >
        <MicOff
          size={dim}
          color={theme.mode === 'dark' ? '#fde68a' : '#78350f'}
          strokeWidth={2.4}
        />
      </View>
    </View>
  );
}

function HtmlVideo({
  track,
  mirror,
  clipRadius,
}: {
  track: MediaStreamTrack | null | undefined;
  mirror?: boolean;
  clipRadius?: number;
}) {
  const { theme } = useShellTheme();
  const r = clipRadius ?? CIRCLE_TILE_RADIUS;
  const ref = useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!track) {
      el.srcObject = null;
      return;
    }
    const ms = new MediaStream([track]);
    el.srcObject = ms;
    void el.play().catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [track]);
  if (!track) return null;
  return React.createElement('video', {
    ref,
    autoPlay: true,
    playsInline: true,
    muted: true,
    style: {
      width: '100%',
      height: '100%',
      objectFit: 'cover',
      borderRadius: r,
      transform: mirror ? 'scaleX(-1)' : undefined,
      backgroundColor: theme.surface,
    },
  });
}

function AudioAvatarFace({
  label,
  micOff,
  avatarUri,
  diameter,
  clipRadius,
  mutedMicSize,
  showLabel,
  bordered = true,
}: {
  label: string;
  micOff?: boolean;
  avatarUri?: string | null;
  diameter: number;
  clipRadius: number;
  mutedMicSize?: 'sm' | 'md' | 'lg';
  showLabel?: boolean;
  bordered?: boolean;
}) {
  const { theme } = useShellTheme();
  const resolved = voiceAvatarDisplayUri(avatarUri ?? null);
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [resolved]);

  const compact = (label || '?').replace(/\s+/g, '');
  const initial =
    compact.length >= 2 ? compact.slice(0, 2).toUpperCase() : (label || '?').slice(0, 1).toUpperCase();
  const showPhoto = Boolean(resolved && !imgFailed);
  const innerBubble = Math.max(44, Math.floor(diameter * 0.52));
  const fontSize = diameter >= CIRCLE_TILE_SIZE ? 20 : 15;

  return (
    <View style={[styles.avatarColumn, { width: diameter }]}>
      <View
        style={[
          styles.avatarFaceShell,
          {
            width: diameter,
            height: diameter,
            borderRadius: clipRadius,
            borderWidth: bordered ? 1 : 0,
            borderColor: bordered ? theme.border : 'transparent',
            backgroundColor: theme.surface,
          },
        ]}
      >
        {showPhoto ? (
          <Image
            source={{ uri: resolved }}
            style={{ position: 'absolute', left: 0, top: 0, width: diameter, height: diameter }}
            resizeMode="cover"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <View
            style={[
              styles.initialsBubble,
              {
                width: innerBubble,
                height: innerBubble,
                borderRadius: innerBubble / 2,
                backgroundColor: theme.avatarFallbackBg,
                borderColor: theme.accent,
              },
            ]}
          >
            <Text style={[styles.audioInitial, { color: theme.roomsTitle, fontSize }]}>{initial}</Text>
          </View>
        )}
        {micOff ? <MutedMicOverlay size={mutedMicSize ?? 'md'} /> : null}
      </View>
      {showLabel ? (
        <Text style={[styles.participantName, { color: theme.roomsTitle }]} numberOfLines={1}>
          {label}
        </Text>
      ) : null}
    </View>
  );
}

type CallSlot =
  | { kind: 'self'; key: string; label: string }
  | { kind: 'remote'; key: string; label: string; participant: ParticipantLike; index: number };

function VoiceRoomChrome({
  onLeave,
  meetingId,
  signalingRoomId,
  circleId,
  inviteLocaleZh,
  selfProfileImageUrl,
  hostUserId,
  mode = 'voice',
}: {
  onLeave: () => void;
  meetingId: string;
  signalingRoomId: string;
  circleId?: string | null;
  inviteLocaleZh?: boolean;
  selfProfileImageUrl?: string | null;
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
  const [focusOverride, setFocusOverride] = useState<string | null>(null);
  const { width: windowWidth } = useWindowDimensions();

  useEffect(() => {
    if (!meeting || roomJoined) return;
    void meeting.joinRoom();
  }, [meeting, roomJoined]);

  /** Voice rooms: hard-stop camera + screen share after join (preset / remote state can still enable tracks). */
  useEffect(() => {
    if (!meeting || !roomJoined || isVideoMode) return;
    void (async () => {
      try {
        await meeting.self.disableScreenShare?.();
        await meeting.self.disableVideo?.();
      } catch {
        /* SDK may noop if already off */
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
      /** Voice rooms must remain audio-only — turn off camera and screen share. */
      if (!isVideoMode) {
        try {
          if (meeting.self.screenShareEnabled) void meeting.self.disableScreenShare?.();
          if (meeting.self.videoEnabled) void meeting.self.disableVideo?.();
        } catch {
          /* keep UI responsive even if SDK rejects toggle */
        }
      }
    };
    meeting.self.on('audioUpdate', syncAudio);
    meeting.self.on('videoUpdate', syncVideo);
    try {
      meeting.self.on('screenShareUpdate', syncVideo);
    } catch {
      /* optional SDK event */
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
  const total = others.length + 1;
  /** Sidebar when multi-party on normal widths; stacked strip only below ~400px. */
  const layoutSideRail = total > 1 && windowWidth >= 400;

  const selfHost = meeting ? readIsHost(meeting.self) : false;
  const defaultFocusKey = useMemo(() => {
    if (hostUserId && normCircleUserId(hostUserId)) {
      const ri = others.findIndex((p) => participantMatchesCircleUser(p, hostUserId));
      if (ri >= 0) return peerFocusKey(others[ri], ri);
      if (meeting && selfMatchesCircleUser(meeting.self, hostUserId)) return SELF_FOCUS_KEY;
    }
    const hi = others.findIndex((p) => readIsHost(p));
    if (hi >= 0) return peerFocusKey(others[hi], hi);
    if (selfHost) return SELF_FOCUS_KEY;
    if (others.length) return peerFocusKey(others[0], 0);
    return SELF_FOCUS_KEY;
  }, [others, selfHost, hostUserId, meeting]);

  const slots: CallSlot[] = useMemo(() => {
    const youLabel = inviteLocaleZh ? '你' : 'You';
    const out: CallSlot[] = [{ kind: 'self', key: SELF_FOCUS_KEY, label: youLabel }];
    others.forEach((p, i) =>
      out.push({
        kind: 'remote',
        key: peerFocusKey(p, i),
        label: (p.name || 'Guest').slice(0, 24),
        participant: p,
        index: i,
      })
    );
    return out;
  }, [others, inviteLocaleZh]);

  const effectiveFocusKey = focusOverride ?? defaultFocusKey;
  const mainSlot = slots.find((s) => s.key === effectiveFocusKey) ?? slots[0];
  const railSlots = slots.filter((s) => s.key !== mainSlot.key);

  useEffect(() => {
    if (!focusOverride) return;
    if (!slots.some((s) => s.key === focusOverride)) setFocusOverride(null);
  }, [slots, focusOverride]);

  const railAndGutter = layoutSideRail ? RAIL_TILE_SIZE + 36 + 14 + 32 : 32;
  const mainAvatarDiameter = Math.min(
    420,
    Math.max(160, Math.floor(windowWidth - railAndGutter))
  );
  const mainAvatarClipR = Math.max(14, Math.floor(mainAvatarDiameter / 2));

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
      console.warn('[VoiceRoom web] copy invite', e);
    }
  }, [inviteUrl, labels.copiedBody, labels.copiedTitle]);

  const onShareInvite = useCallback(async () => {
    const text = inviteLocaleZh
      ? `加入 Circle 语音房：\n${inviteUrl}`
      : `Join this Circle voice room:\n${inviteUrl}`;
    try {
      if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
        await navigator.share({
          title: inviteLocaleZh ? 'Circle 语音' : 'Circle voice',
          text,
          url: inviteUrl,
        });
        return;
      }
      await Clipboard.setStringAsync(inviteUrl);
      Alert.alert(labels.copiedTitle, labels.copiedBody);
    } catch (e: unknown) {
      const msg = typeof e === 'object' && e && 'name' in e ? String((e as { name?: string }).name) : '';
      if (msg === 'AbortError') return;
      try {
        await Clipboard.setStringAsync(inviteUrl);
        Alert.alert(labels.copiedTitle, labels.copiedBody);
      } catch {
        /* */
      }
    }
  }, [inviteUrl, inviteLocaleZh, labels.copiedBody, labels.copiedTitle]);

  const toggleMute = useCallback(async () => {
    if (!meeting) return;
    try {
      if (meeting.self.audioEnabled) {
        await meeting.self.disableAudio?.();
      } else {
        await meeting.self.enableAudio?.();
      }
    } catch (e) {
      console.warn('[VoiceRoom web] toggle mute', e);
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
      console.warn('[VoiceRoom web] toggle video', e);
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

  const showSelfVideo = isVideoMode && Boolean(selfVideoOrScreenTrack(meeting.self));
  const iconPrimary = theme.roomsTitle;
  const iconMutedAccent = theme.mode === 'dark' ? 'rgba(251, 191, 36, 0.95)' : 'rgba(180, 83, 9, 0.95)';
  const callCap = isVideoMode ? VIDEO_CALL_MAX_PARTICIPANTS : VOICE_CALL_MAX_PARTICIPANTS;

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
            {inviteLocaleZh
              ? `${total}/${callCap} 人在通话`
              : `${total}/${callCap} in call`}
            {others.length === 0
              ? inviteLocaleZh
                ? ' · 使用下方邀请链接或从「房间」加入'
                : ' · use invite link below or join from Rooms'
              : ''}
          </Text>
        </View>
      </View>

      <View style={styles.stage}>
        {others.length === 0 ? (
          <Text style={[styles.soloHint, { color: theme.roomsMuted }]}>
            {inviteLocaleZh
              ? '已连接。使用下方邀请链接，或让对方在「房间」加入同一会话即可。'
              : 'You’re connected. Share the invite link below, or others can join the same live room from the Rooms tab — they’ll appear here automatically.'}
          </Text>
        ) : null}
        <View
          style={[styles.stageLayout, !layoutSideRail && styles.stageLayoutStacked]}
        >
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={
              inviteLocaleZh ? '点按复原默认主讲人视图' : 'Tap to restore default presenter view'
            }
            onPress={() => setFocusOverride(null)}
            style={({ pressed }) => [
              styles.mainStageWrap,
              layoutSideRail ? styles.mainStageGrow : [styles.mainStageStackedWidth, styles.mainStageStackedFill],
              pressed && styles.pressed,
            ]}
          >
            <View
              style={[
                styles.mainStageMedia,
                {
                  borderColor: theme.border,
                  backgroundColor: isVideoMode ? '#0f172a' : theme.surface2,
                },
              ]}
            >
              {mainSlot.kind === 'self' ? (
                <>
                  {showSelfVideo ? (
                    <>
                      <HtmlVideo track={selfVideoOrScreenTrack(meeting.self)} mirror clipRadius={16} />
                      {muted ? <MutedMicOverlay size="lg" /> : null}
                    </>
                  ) : (
                    <View style={styles.mainAvatarCenter}>
                      <AudioAvatarFace
                        label=""
                        micOff={muted}
                        avatarUri={meeting.self.picture ?? selfProfileImageUrl ?? null}
                        diameter={mainAvatarDiameter}
                        clipRadius={mainAvatarClipR}
                        showLabel={false}
                        bordered={false}
                        mutedMicSize="lg"
                      />
                    </View>
                  )}
                </>
              ) : (
                <>
                  {isVideoMode && participantVideoOrScreenTrack(mainSlot.participant) ? (
                    <>
                      <HtmlVideo track={participantVideoOrScreenTrack(mainSlot.participant)} clipRadius={16} />
                      {mainSlot.participant.audioEnabled === false ? (
                        <MutedMicOverlay size="lg" />
                      ) : null}
                    </>
                  ) : (
                    <View style={styles.mainAvatarCenter}>
                      <AudioAvatarFace
                        label=""
                        micOff={mainSlot.participant.audioEnabled === false}
                        avatarUri={mainSlot.participant.picture ?? null}
                        diameter={mainAvatarDiameter}
                        clipRadius={mainAvatarClipR}
                        showLabel={false}
                        bordered={false}
                        mutedMicSize="lg"
                      />
                    </View>
                  )}
                </>
              )}
            </View>
            <View style={styles.mainStageCaptionWrap}>
              <Text style={[styles.mainStageCaption, { color: theme.roomsTitle }]}>
                {mainSlot.label}
              </Text>
              {focusOverride != null && focusOverride !== defaultFocusKey ? (
                <Text style={[styles.pinHint, { color: theme.roomsMuted }]}>
                  {inviteLocaleZh
                    ? '点按主画面恢复默认主讲人'
                    : 'Tap spotlight to restore default presenter'}
                </Text>
              ) : null}
            </View>
          </Pressable>

          <ScrollView
            horizontal={!layoutSideRail}
            showsHorizontalScrollIndicator={false}
            showsVerticalScrollIndicator={false}
            style={layoutSideRail ? styles.railColumn : styles.railRowScroll}
            contentContainerStyle={
              layoutSideRail ? styles.railColumnInner : styles.railRowInner
            }
          >
            {railSlots.map((slot) => (
              <Pressable
                key={slot.key}
                accessibilityRole="button"
                accessibilityLabel={
                  inviteLocaleZh ? `查看 ${slot.label}` : `Focus ${slot.label}`
                }
                onPress={() => setFocusOverride(slot.key)}
                style={({ pressed }) => [styles.railSlotOuter, pressed && styles.pressed]}
              >
                {slot.kind === 'self' ? (
                  <>
                    <View style={[styles.railTile, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                      {isVideoMode && selfVideoOrScreenTrack(meeting.self) ? (
                        <>
                          <HtmlVideo
                            track={selfVideoOrScreenTrack(meeting.self)}
                            mirror
                            clipRadius={RAIL_TILE_RADIUS}
                          />
                          {muted ? <MutedMicOverlay size="sm" /> : null}
                        </>
                      ) : (
                        <AudioAvatarFace
                          label=""
                          micOff={muted}
                          avatarUri={meeting.self.picture ?? selfProfileImageUrl ?? null}
                          diameter={RAIL_TILE_SIZE}
                          clipRadius={RAIL_TILE_RADIUS}
                          showLabel={false}
                          bordered={false}
                          mutedMicSize="sm"
                        />
                      )}
                    </View>
                    <Text style={[styles.railCaption, { color: theme.roomsTitle }]} numberOfLines={1}>
                      {slot.label}
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={[styles.railTile, { borderColor: theme.border, backgroundColor: theme.surface }]}>
                      {isVideoMode && participantVideoOrScreenTrack(slot.participant) ? (
                        <>
                          <HtmlVideo track={participantVideoOrScreenTrack(slot.participant)} clipRadius={RAIL_TILE_RADIUS} />
                          {slot.participant.audioEnabled === false ? (
                            <MutedMicOverlay size="sm" />
                          ) : null}
                        </>
                      ) : (
                        <AudioAvatarFace
                          label=""
                          micOff={slot.participant.audioEnabled === false}
                          avatarUri={slot.participant.picture ?? null}
                          diameter={RAIL_TILE_SIZE}
                          clipRadius={RAIL_TILE_RADIUS}
                          showLabel={false}
                          bordered={false}
                          mutedMicSize="sm"
                        />
                      )}
                    </View>
                    <Text style={[styles.railCaption, { color: theme.roomsTitle }]} numberOfLines={1}>
                      {slot.label}
                    </Text>
                  </>
                )}
              </Pressable>
            ))}
          </ScrollView>
        </View>
      </View>

      <View style={[styles.toolbar, { borderTopColor: theme.borderSubtle }]}>
        <Pressable
          accessibilityRole="button"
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
            accessibilityRole="button"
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
          accessibilityRole="button"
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
          accessibilityRole="button"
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
          accessibilityRole="button"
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
  selfProfileImageUrl,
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
            <View style={[styles.center, { backgroundColor: 'transparent' }]}>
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
              selfProfileImageUrl={selfProfileImageUrl}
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
    paddingHorizontal: 12,
    paddingTop: 8,
    paddingBottom: 8,
  },
  liveChatWrap: {
    flexGrow: 0,
    flexShrink: 1,
    minHeight: 96,
    maxHeight: Platform.OS === 'web' ? 240 : 200,
    marginTop: 8,
    marginBottom: 4,
    paddingTop: 4,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', padding: 24 },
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
  title: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  sub: { marginTop: 4, fontSize: 13, lineHeight: 18 },
  hint: { marginTop: 12, textAlign: 'center', fontSize: 14 },
  soloHint: {
    fontSize: 13,
    lineHeight: 20,
    marginBottom: 12,
    textAlign: 'center',
    maxWidth: 420,
    alignSelf: 'center',
  },
  stage: {
    flex: 1,
    minHeight: 0,
    justifyContent: 'flex-start',
  },
  stageLayout: {
    flex: 1,
    minHeight: 0,
    flexDirection: 'row',
    gap: 10,
    alignItems: 'stretch',
  },
  stageLayoutStacked: {
    flexDirection: 'column',
  },
  mainStageWrap: {
    flexDirection: 'column',
    alignSelf: 'stretch',
    alignItems: 'stretch',
    minWidth: 0,
  },
  mainStageGrow: {
    flex: 1,
    minHeight: 0,
  },
  mainStageStackedWidth: {
    width: '100%',
    minHeight: 0,
  },
  mainStageStackedFill: {
    flex: 1,
    minHeight: 0,
  },
  mainStageMedia: {
    width: '100%',
    flex: 1,
    minHeight: 0,
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: StyleSheet.hairlineWidth,
    position: 'relative',
    /** Tint comes from inline styles (voice = soft card, video = near-black stage). */
    backgroundColor: 'transparent',
  },
  mainAvatarCenter: {
    flex: 1,
    minHeight: 0,
    justifyContent: 'center',
    alignItems: 'center',
  },
  mainStageCaptionWrap: {
    alignItems: 'center',
    marginTop: 12,
    paddingHorizontal: 8,
    width: '100%',
    flexShrink: 0,
  },
  mainStageCaption: {
    fontSize: 15,
    fontWeight: '800',
    textAlign: 'center',
  },
  pinHint: {
    marginTop: 6,
    fontSize: 11,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 15,
  },
  railColumn: {
    width: RAIL_TILE_SIZE + 32,
    flexShrink: 0,
    alignSelf: 'stretch',
    minHeight: 0,
    maxHeight: '100%',
  },
  railColumnInner: {
    gap: 10,
    alignItems: 'center',
    paddingVertical: 6,
    paddingBottom: 8,
    flexGrow: 1,
  },
  railRowScroll: {
    flexGrow: 0,
    flexShrink: 0,
    maxHeight: RAIL_TILE_SIZE + 56,
    marginTop: 8,
  },
  railRowInner: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'flex-start',
    paddingHorizontal: 2,
    paddingBottom: 4,
  },
  railSlotOuter: {
    alignItems: 'center',
    width: RAIL_TILE_SIZE + 20,
  },
  railTile: {
    width: RAIL_TILE_SIZE,
    height: RAIL_TILE_SIZE,
    borderRadius: RAIL_TILE_RADIUS,
    overflow: 'hidden',
    position: 'relative',
    borderWidth: 1,
  },
  railCaption: {
    marginTop: 5,
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    maxWidth: RAIL_TILE_SIZE + 18,
  },
  mutedOverlayTop: {
    position: 'absolute',
    top: 6,
    left: 0,
    right: 0,
    alignItems: 'center',
    zIndex: 4,
  },
  mutedIconBubble: {
    borderRadius: 999,
  },
  avatarColumn: {
    alignItems: 'center',
  },
  avatarFaceShell: {
    overflow: 'hidden',
    justifyContent: 'center',
    alignItems: 'center',
    position: 'relative',
  },
  initialsBubble: {
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  audioInitial: { fontSize: 20, fontWeight: '800' },
  participantName: {
    marginTop: 6,
    fontSize: 12,
    fontWeight: '700',
    textAlign: 'center',
    width: '100%',
  },
  toolbar: {
    flexShrink: 0,
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'center',
    alignItems: 'center',
    gap: 14,
    paddingTop: 16,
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
  pressed: { opacity: 0.88 },
});
