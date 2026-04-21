import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigationStore } from '../../hooks/useNavigationStore';
import { Animated, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  fetchActiveVoiceRoomsApi,
  joinVoiceRoomApi,
  leaveVoiceRoomApi,
  startVoiceRoomApi,
  type LiveVoiceRoom,
} from '../../lib/circleSpacesApi';
import { ensureSession, setMemoryAccessToken } from '../../lib/circleSession';
import {
  joinVoiceSignalingRoom,
  leaveVoiceSignalingRoom,
  subscribeVoicePresence,
} from '../../lib/voiceRoomSignaling';
import { AppScreenHeader } from '../../components/AppScreenHeader';
import VoiceRoomComponent from '../../components/voice/VoiceRoomComponent';
import {
  createDirectRealtimeVoiceRoom,
  createRealtimeVoiceRoom,
  hasRealtimeVoiceWorkerUrl,
  joinRealtimeVoiceRoom,
  leaveRealtimeVoiceRoom,
} from '../../lib/realtimeVoiceApi';
import { ringDmVoiceInvite } from '../../lib/dmVoiceApi';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';

type Props = {
  /** Opens the circle’s text chat (not the voice call UI). */
  onOpenCircleChat?: (targetId: string) => void;
};

type ActiveLiveCall = {
  /** Empty when this is a 1:1 RealtimeKit call (no SQLite voice_rooms row). */
  roomId: string;
  meetingId: string;
  authToken: string;
};

const MAX_ROOM_PARTICIPANTS = 5;
const VOICE_WORKER_SETUP_HINT =
  'Voice calling is not configured yet. Add EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to client/.env and restart the Expo app.';

async function syncVoiceSignalingForRooms(
  userId: string,
  accessToken: string | null | undefined,
  list: LiveVoiceRoom[]
) {
  for (const r of list) {
    if (!r.joinedByMe) continue;
    try {
      await joinVoiceSignalingRoom(userId, r.roomId, accessToken);
    } catch (e) {
      console.warn('[voice rooms] signaling join', e);
    }
  }
}

export default function RoomsScreen({ onOpenCircleChat }: Props) {
  const { theme } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const isZh = lang === 'zh';
  const nav = useNavigationStore();
  const lastDmDirectSeq = useRef(0);
  const lastCalleeSeq = useRef(0);
  const pulse = useRef(new Animated.Value(0.55)).current;
  const [rooms, setRooms] = useState<LiveVoiceRoom[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  /** Live peers in Socket.IO `/voice` room (signaling), keyed by `roomId`. */
  const [liveByRoom, setLiveByRoom] = useState<Record<string, number>>({});
  const [activeCall, setActiveCall] = useState<ActiveLiveCall | null>(null);
  const voiceWorkerReady = hasRealtimeVoiceWorkerUrl();

  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 1100, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 0.55, duration: 1100, useNativeDriver: true }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [pulse]);

  const load = useCallback(async () => {
    const s = await ensureSession();
    setMemoryAccessToken(s.accessToken ?? null);
    const next = await fetchActiveVoiceRoomsApi(s.userId, {
      limit: 20,
    });
    setRooms(next);
    await syncVoiceSignalingForRooms(s.userId, s.accessToken ?? null, next);
  }, []);

  const leaveEntireCall = useCallback(
    async (call: ActiveLiveCall) => {
      try {
        await leaveRealtimeVoiceRoom(call.meetingId);
      } catch {
        /* */
      }
      try {
        if (call.roomId) {
          const s = await ensureSession();
          setMemoryAccessToken(s.accessToken ?? null);
          await leaveVoiceSignalingRoom(s.userId, call.roomId);
          await leaveVoiceRoomApi(s.userId, call.roomId);
        }
      } catch (e) {
        console.warn('[voice rooms] leave call', e);
      } finally {
        setActiveCall((curr) => (curr?.meetingId === call.meetingId ? null : curr));
      }
      await load();
    },
    [load]
  );

  const beginVoiceRoom = useCallback(
    async (callTitle: string) => {
      setStartBusy(true);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const created = await startVoiceRoomApi(s.userId, 'main');
        try {
          await joinVoiceSignalingRoom(s.userId, created.roomId, s.accessToken ?? null);
        } catch (e) {
          console.warn('[voice rooms] signaling after start', e);
        }
        const live = await createRealtimeVoiceRoom({
          title: callTitle.trim() || created.title,
          circleId: created.circleId,
        });
        setActiveCall({
          roomId: created.roomId,
          meetingId: live.meetingId,
          authToken: live.authToken,
        });
        await load();
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        setStartBusy(false);
      }
    },
    [load, voiceWorkerReady, activeCall, t, isZh]
  );

  const beginDmDirectCall = useCallback(
    async (peerUserId: string, peerName: string) => {
      setStartBusy(true);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const title = isZh ? `通话 · ${peerName}` : `Call · ${peerName}`;
        const live = await createDirectRealtimeVoiceRoom({ peerUserId, title });
        try {
          await ringDmVoiceInvite({
            peerUserId,
            meetingId: live.meetingId,
            callerDisplayName: s.displayName || 'Circle member',
          });
        } catch (e) {
          console.warn('[dm voice] ring', e);
        }
        setActiveCall({ roomId: '', meetingId: live.meetingId, authToken: live.authToken });
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        setStartBusy(false);
      }
    },
    [voiceWorkerReady, activeCall, t, isZh]
  );

  const joinDmMeetingAsCallee = useCallback(
    async (meetingId: string) => {
      setStartBusy(true);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const live = await joinRealtimeVoiceRoom(meetingId);
        setActiveCall({ roomId: '', meetingId: live.meetingId, authToken: live.authToken });
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        setStartBusy(false);
      }
    },
    [voiceWorkerReady, activeCall, t, isZh]
  );

  const startRoom = useCallback(() => {
    void beginVoiceRoom(isZh ? 'Circle 语音房' : 'Circle voice room');
  }, [beginVoiceRoom]);

  useEffect(() => {
    if (nav.activeTab !== 'rooms') return;
    if (nav.dmDirectCallSeq === 0) return;
    if (nav.dmDirectCallSeq <= lastDmDirectSeq.current) return;
    if (activeCall || startBusy) return;
    lastDmDirectSeq.current = nav.dmDirectCallSeq;
    void beginDmDirectCall(nav.dmDirectCallPeerUserId, nav.dmDirectCallPeerName || (isZh ? 'Circle 成员' : 'Circle member'));
  }, [
    nav.activeTab,
    nav.dmDirectCallSeq,
    nav.dmDirectCallPeerUserId,
    nav.dmDirectCallPeerName,
    activeCall,
    startBusy,
    beginDmDirectCall,
  ]);

  useEffect(() => {
    if (nav.activeTab !== 'rooms') return;
    if (!nav.dmCalleeJoinMeetingId || nav.dmCalleeJoinSeq === 0) return;
    if (nav.dmCalleeJoinSeq <= lastCalleeSeq.current) return;
    if (activeCall || startBusy) return;
    lastCalleeSeq.current = nav.dmCalleeJoinSeq;
    void joinDmMeetingAsCallee(nav.dmCalleeJoinMeetingId);
  }, [
    nav.activeTab,
    nav.dmCalleeJoinSeq,
    nav.dmCalleeJoinMeetingId,
    activeCall,
    startBusy,
    joinDmMeetingAsCallee,
  ]);

  const joinAndEnterCall = useCallback(
    async (room: LiveVoiceRoom) => {
      setBusyRoomId(room.roomId);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        if (!room.joinedByMe) {
          if (room.participantCount >= MAX_ROOM_PARTICIPANTS) {
            throw new Error('This call already has 5 participants.');
          }
          await joinVoiceRoomApi(s.userId, room.roomId);
        }
        try {
          await joinVoiceSignalingRoom(s.userId, room.roomId, s.accessToken ?? null);
        } catch (e) {
          console.warn('[voice rooms] signaling join', e);
        }
        const live = await joinRealtimeVoiceRoom({ circleId: room.circleId });
        setActiveCall({
          roomId: room.roomId,
          meetingId: live.meetingId,
          authToken: live.authToken,
        });
        await load();
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        setBusyRoomId(null);
      }
    },
    [load, voiceWorkerReady, t]
  );

  useEffect(() => {
    let off: (() => void) | undefined;
    let cancelled = false;
    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setMemoryAccessToken(s.accessToken ?? null);
        off = subscribeVoicePresence(
          s.userId,
          (p) => {
            const n = Array.isArray(p.participants) ? p.participants.length : 0;
            setLiveByRoom((prev) => ({ ...prev, [p.roomId]: n }));
          },
          s.accessToken ?? null
        );
      } catch {
        /* */
      }
    })();
    return () => {
      cancelled = true;
      off?.();
    };
  }, []);

  useEffect(() => {
    let alive = true;
    (async () => {
      setError(null);
      try {
        await load();
      } catch (e) {
        if (alive) setError(humanizeCircleFetchError(e, t));
      }
    })();
    return () => {
      alive = false;
    };
  }, [load, t]);

  const onRefresh = useCallback(async () => {
    setRefreshing(true);
    setError(null);
    try {
      await load();
    } catch (e) {
      setError(humanizeCircleFetchError(e, t));
    } finally {
      setRefreshing(false);
    }
  }, [load, t]);

  if (activeCall) {
    return (
      <View style={{ flex: 1, backgroundColor: '#020617' }}>
        <VoiceRoomComponent
          authToken={activeCall.authToken}
          meetingId={activeCall.meetingId}
          onLeave={() => {
            void leaveEntireCall(activeCall);
          }}
        />
      </View>
    );
  }

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={styles.wrap}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
    >
      <AppScreenHeader
        title={isZh ? '语音与视频' : 'Voice and video'}
        subtitle={
          isZh
            ? 'Cloudflare RealtimeKit：在你的圈子里进行实时语音和视频（每房最多 5 人）。点击加入进入通话。设置 EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL 后可从个人主页发起 1:1 通话。'
            : 'Cloudflare RealtimeKit: live mic and camera in your circles (up to 5 per room). Join opens the call UI. Profile Voice starts a 1:1 call when EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL is set.'
        }
        style={{ paddingBottom: 4 }}
      />
      {error ? (
        <View
          style={[
            styles.errorBox,
            { borderColor: theme.roomsErrorBorder, backgroundColor: theme.roomsErrorBg },
          ]}
        >
          <Text style={[styles.errorText, { color: theme.roomsErrorText }]}>{error}</Text>
        </View>
      ) : null}
      {!voiceWorkerReady && !error ? (
        <View
          style={[
            styles.errorBox,
            { borderColor: theme.roomsErrorBorder, backgroundColor: theme.roomsErrorBg },
          ]}
        >
          <Text style={[styles.errorText, { color: theme.roomsErrorText }]}>{VOICE_WORKER_SETUP_HINT}</Text>
        </View>
      ) : null}
      {!error ? (
        <View
          style={[
            styles.hero,
            { borderColor: theme.roomsHeroBorder, backgroundColor: theme.roomsHeroBg },
          ]}
        >
          <View style={[styles.heroDotWrap, { backgroundColor: theme.accentSoft }]}>
            <Animated.View style={[styles.heroDot, { opacity: pulse, backgroundColor: theme.accent }]} />
          </View>
          <Text style={[styles.heroText, { color: theme.roomsHeroText }]}>
            {isZh ? `当前有 ${rooms.length} 个直播语音房` : `${rooms.length} rooms live now`}
          </Text>
        </View>
      ) : null}
      <Pressable
        style={({ pressed }) => [
          styles.startBtn,
          { backgroundColor: theme.accent },
          !voiceWorkerReady && { opacity: 0.55 },
          (pressed || startBusy) && { opacity: 0.88 },
        ]}
        onPress={() => void startRoom()}
        disabled={startBusy || !voiceWorkerReady}
      >
        <Text style={[styles.startBtnText, { color: theme.accentFg }]}>
          {startBusy ? (isZh ? '启动中…' : 'Starting…') : (isZh ? '开始语音房' : 'Start Voice Room')}
        </Text>
      </Pressable>
      {!error && rooms.length === 0 ? (
        <View
          style={[
            styles.emptyCard,
            { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg },
          ]}
        >
          <Text style={[styles.emptyTitle, { color: theme.roomsEmptyTitle }]}>{isZh ? '当前没有活跃语音通话' : 'No active voice calls right now'}</Text>
          <Text style={[styles.muted, { color: theme.roomsMuted }]}>{isZh ? '你可以先发起一个，其他人可立即加入。' : 'Start one and others can join instantly.'}</Text>
        </View>
      ) : null}
      {rooms.map((room) => (
        <View
          key={room.roomId}
          style={[styles.card, { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg }]}
        >
          {(() => {
            const roomIsFull = room.participantCount >= MAX_ROOM_PARTICIPANTS;
            const busy = busyRoomId === room.roomId;
            const canJoin = voiceWorkerReady && (room.joinedByMe || !roomIsFull);
            return (
              <>
          <View style={styles.cardTop}>
            <View
              style={[
                styles.livePill,
                { backgroundColor: theme.accentSoft, borderColor: theme.roomsHeroBorder },
              ]}
            >
              <Animated.View style={[styles.liveDot, { opacity: pulse, backgroundColor: theme.accent }]} />
              <Text style={[styles.liveText, { color: theme.roomsLiveText }]}>{isZh ? '直播中' : 'LIVE'}</Text>
            </View>
            <Text style={[styles.listeners, { color: theme.roomsListeners }]}>
              {isZh ? `${room.participantCount} 人在成员列表` : `${room.participantCount} in roster`}
              {liveByRoom[room.roomId] != null ? (isZh ? ` · ${liveByRoom[room.roomId]} 人在线` : ` · ${liveByRoom[room.roomId]} live`) : ''}
            </Text>
          </View>
          <Text style={[styles.cardTitle, { color: theme.roomsCardTitle }]}>{room.circleTitle}</Text>
          <Text style={[styles.cardSub, { color: theme.roomsCardSub }]}>{room.title}</Text>
          <View style={styles.cardActions}>
            <Pressable
              style={({ pressed }) => [
                styles.joinBtn,
                { backgroundColor: canJoin ? theme.accent : '#9ca3af' },
                (pressed || busy) && { opacity: 0.88 },
              ]}
              onPress={() => void joinAndEnterCall(room)}
              disabled={busy || !canJoin}
            >
              <Text style={[styles.joinBtnText, { color: theme.accentFg }]}>
                {busy
                  ? (isZh ? '请稍候…' : 'Please wait…')
                  : !voiceWorkerReady
                    ? (isZh ? '需要先配置' : 'Setup Required')
                    : room.joinedByMe
                      ? (isZh ? '进入通话' : 'Enter Call')
                      : canJoin
                        ? (isZh ? '加入通话' : 'Join Call')
                        : (isZh ? '房间已满' : 'Room Full')}
              </Text>
            </Pressable>
            <Pressable
              style={({ pressed }) => [
                styles.chatBtn,
                { borderColor: theme.roomsChatBtnBorder },
                pressed && { opacity: 0.82 },
              ]}
              onPress={() => onOpenCircleChat?.(room.slug || room.circleId)}
            >
              <Text style={[styles.chatBtnText, { color: theme.roomsChatBtnText }]}>{isZh ? '圈子聊天' : 'Circle chat'}</Text>
            </Pressable>
          </View>
              </>
            );
          })()}
        </View>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingHorizontal: 16, paddingTop: 0, paddingBottom: 132, gap: 12 },
  hero: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 8,
    borderRadius: 999,
    borderWidth: 1,
    paddingVertical: 6,
    paddingHorizontal: 12,
  },
  heroDotWrap: {
    width: 14,
    height: 14,
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroDot: { width: 7, height: 7, borderRadius: 999 },
  heroText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.2 },
  startBtn: {
    borderRadius: 12,
    minHeight: 46,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  startBtnText: { fontWeight: '800', fontSize: 14 },
  muted: { fontWeight: '600' },
  errorBox: {
    marginTop: 10,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { fontWeight: '700' },
  emptyCard: {
    marginTop: 10,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  emptyTitle: { fontWeight: '800' },
  card: {
    borderRadius: 18,
    borderWidth: 1,
    padding: 15,
    gap: 6,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  livePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderWidth: 1,
  },
  liveDot: { width: 7, height: 7, borderRadius: 999 },
  liveText: { fontWeight: '800', fontSize: 11 },
  listeners: { fontSize: 12, fontWeight: '700' },
  cardTitle: { fontWeight: '800', fontSize: 17, marginTop: 2 },
  cardSub: { marginTop: 2, fontWeight: '500' },
  cardActions: { flexDirection: 'row', gap: 8, marginTop: 10 },
  joinBtn: {
    flex: 1,
    minHeight: 40,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: { fontWeight: '800', fontSize: 13 },
  chatBtn: {
    minWidth: 94,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  chatBtnText: { fontWeight: '700', fontSize: 12 },
});
