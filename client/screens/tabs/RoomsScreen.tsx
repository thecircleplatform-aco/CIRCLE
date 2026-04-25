import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigationStore } from '../../hooks/useNavigationStore';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import {
  discoverCirclesApi,
  fetchActiveVoiceRoomsApi,
  joinVoiceRoomApi,
  leaveVoiceRoomApi,
  listPrivateDmChatsApi,
  listUserGroupsApi,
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
import { fetchMessages, type ServerMessage } from '../../lib/circleMessagesApi';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bot, Mic, Video } from 'lucide-react-native';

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
/** When true, the tab shows a placeholder instead of the voice room list (calls from nav may still open the call UI). */
const ROOMS_COMING_SOON = true;
const VOICE_WORKER_SETUP_HINT =
  'Voice calling is not configured yet. Add EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to client/.env and restart the Expo app.';
const COMPANION_MEMORY_KEY = 'circle_rooms_companion_memory_v1';

type RoomMode = 'voice' | 'video' | 'companion';

type CompanionMemoryEntry = {
  query: string;
  answer: string;
  createdAt: number;
};

type CompanionChatSource = {
  id: string;
  title: string;
  chatId: string;
  kind: 'dm' | 'circle' | 'group';
};

type RoomOption = {
  key: RoomMode;
  label: string;
  icon: 'mic' | 'video' | 'bot';
};

function messagePlainText(m: ServerMessage): string {
  if (m.kind === 'deleted') return '';
  if (m.kind === 'poll') {
    return [m.poll.question, ...m.poll.options.map((o) => o.text)].join(' ').trim();
  }
  if (m.kind === 'voice') return String(m.voiceTranscript || '').trim();
  if (m.kind === 'text' || m.kind == null) return String(m.text || '').trim();
  return '';
}

function normalizeWords(input: string): string[] {
  return String(input || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length >= 2);
}

function rankChatEvidence(query: string, entries: Array<{ source: CompanionChatSource; text: string; sentAt: number }>) {
  const words = normalizeWords(query);
  if (!words.length) return [] as typeof entries;
  const scored = entries
    .map((entry) => {
      const hay = entry.text.toLowerCase();
      let score = 0;
      for (const w of words) {
        if (hay.includes(w)) score += w.length;
      }
      return { entry, score };
    })
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || b.entry.sentAt - a.entry.sentAt)
    .slice(0, 6)
    .map((x) => x.entry);
  return scored;
}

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
  const { width } = useWindowDimensions();
  const isZh = lang === 'zh';
  const compactRoomTabs = width < 430;
  const nav = useNavigationStore();
  const lastDmDirectSeq = useRef(0);
  const lastCalleeSeq = useRef(0);
  const pulse = useRef(new Animated.Value(0.55)).current;
  const [rooms, setRooms] = useState<LiveVoiceRoom[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  const [roomMode, setRoomMode] = useState<RoomMode>('companion');
  /** Live peers in Socket.IO `/voice` room (signaling), keyed by `roomId`. */
  const [liveByRoom, setLiveByRoom] = useState<Record<string, number>>({});
  const [activeCall, setActiveCall] = useState<ActiveLiveCall | null>(null);
  const voiceWorkerReady = hasRealtimeVoiceWorkerUrl();
  const [companionPrompt, setCompanionPrompt] = useState('');
  const [companionBusy, setCompanionBusy] = useState(false);
  const [companionAnswer, setCompanionAnswer] = useState('');
  const [companionEvidence, setCompanionEvidence] = useState<Array<{ source: CompanionChatSource; text: string; sentAt: number }>>([]);
  const [companionMemory, setCompanionMemory] = useState<CompanionMemoryEntry[]>([]);
  const roomOptions: RoomOption[] = [
    { key: 'voice', label: isZh ? '语音' : 'Voice', icon: 'mic' },
    { key: 'video', label: isZh ? '视频' : 'Video', icon: 'video' },
    { key: 'companion', label: isZh ? '陪伴' : 'Companion', icon: 'bot' },
  ];

  const renderRoomTabIcon = useCallback(
    (icon: RoomOption['icon'], color: string) => {
      if (icon === 'mic') return <Mic size={16} color={color} strokeWidth={2.25} />;
      if (icon === 'video') return <Video size={16} color={color} strokeWidth={2.25} />;
      return <Bot size={16} color={color} strokeWidth={2.25} />;
    },
    []
  );

  const pushRoomsSubPath = useCallback((mode: RoomMode) => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const nextPath = `/rooms/${mode}`;
    if (window.location.pathname !== nextPath) {
      window.history.pushState({}, '', nextPath);
    }
  }, []);

  useEffect(() => {
    if (ROOMS_COMING_SOON) return;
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
    if (ROOMS_COMING_SOON) return;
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
    if (ROOMS_COMING_SOON) return;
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

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const readMode = (): RoomMode => {
      const path = window.location.pathname.replace(/\/$/, '').toLowerCase();
      if (path === '/rooms/video') return 'video';
      if (path === '/rooms/companion') return 'companion';
      return 'voice';
    };
    setRoomMode(readMode());
    const onPop = () => setRoomMode(readMode());
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const path = window.location.pathname.replace(/\/$/, '').toLowerCase();
    if (path !== `/rooms/${roomMode}`) {
      window.history.replaceState({}, '', `/rooms/${roomMode}`);
    }
  }, [roomMode]);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(COMPANION_MEMORY_KEY);
        if (!raw || cancelled) return;
        const parsed = JSON.parse(raw) as CompanionMemoryEntry[];
        if (Array.isArray(parsed)) {
          setCompanionMemory(
            parsed
              .filter((x) => x && typeof x.query === 'string' && typeof x.answer === 'string' && Number.isFinite(x.createdAt))
              .sort((a, b) => b.createdAt - a.createdAt)
              .slice(0, 20)
          );
        }
      } catch {
        /* ignore persisted-memory parse errors */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const askCompanion = useCallback(async () => {
    const prompt = companionPrompt.trim();
    if (!prompt || companionBusy) return;
    setCompanionBusy(true);
    setError(null);
    setCompanionAnswer('');
    setCompanionEvidence([]);
    try {
      const s = await ensureSession();
      const [circles, groups, dms] = await Promise.all([
        discoverCirclesApi(s.userId, { limit: 30 }),
        listUserGroupsApi(s.userId, { limit: 30 }),
        listPrivateDmChatsApi(s.userId, { limit: 40 }),
      ]);
      const sources: CompanionChatSource[] = [
        ...dms.map((dm) => ({ id: `dm:${dm.peerUserId}`, title: dm.peerDisplayName || 'DM', chatId: dm.chatId, kind: 'dm' as const })),
        ...circles.filter((c) => c.isMember).map((c) => ({ id: `circle:${c.circleId}`, title: c.title || 'Circle', chatId: c.chatId, kind: 'circle' as const })),
        ...groups.map((g) => ({ id: `group:${g.groupId}`, title: g.title || 'Group', chatId: g.chatId, kind: 'group' as const })),
      ];
      const unique = new Map<string, CompanionChatSource>();
      for (const src of sources) {
        if (src.chatId) unique.set(src.chatId, src);
      }
      const entries: Array<{ source: CompanionChatSource; text: string; sentAt: number }> = [];
      await Promise.all(
        Array.from(unique.values())
          .slice(0, 40)
          .map(async (src) => {
            try {
              const out = await fetchMessages(s.userId, src.chatId, { limit: 80 });
              for (const m of out.messages) {
                const text = messagePlainText(m);
                if (!text) continue;
                entries.push({ source: src, text, sentAt: Number(m.sentAt || 0) });
              }
            } catch {
              /* keep going if one chat can't be loaded */
            }
          })
      );

      const evidence = rankChatEvidence(prompt, entries);
      setCompanionEvidence(evidence);
      const answer =
        evidence.length > 0
          ? [
              'I searched your chats and found these relevant points:',
              ...evidence.slice(0, 4).map((e, i) => `${i + 1}. [${e.source.title}] ${e.text.slice(0, 180)}`),
            ].join('\n')
          : "I couldn't find a direct match in your available chat history yet. Try specific names, topics, or dates.";
      setCompanionAnswer(answer);
      const nextMemory: CompanionMemoryEntry[] = [{ query: prompt, answer, createdAt: Date.now() }, ...companionMemory].slice(0, 20);
      setCompanionMemory(nextMemory);
      void AsyncStorage.setItem(COMPANION_MEMORY_KEY, JSON.stringify(nextMemory));
    } catch (e) {
      setError(humanizeCircleFetchError(e, t));
    } finally {
      setCompanionBusy(false);
    }
  }, [companionPrompt, companionBusy, companionMemory, t]);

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

  if (ROOMS_COMING_SOON) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.comingSoonWrap}
          keyboardShouldPersistTaps="handled"
        >
          <AppScreenHeader
            title={t('nav.rooms')}
            layout="segmentTabs"
            style={{ paddingBottom: 8 }}
            end={
              <View style={[styles.roomSegmentTrack, { backgroundColor: theme.accentSoft }]}>
                {roomOptions.map((opt) => {
                  const active = roomMode === opt.key;
                  return (
                    <Pressable
                      key={opt.key}
                      onPress={() => {
                        setRoomMode(opt.key);
                        pushRoomsSubPath(opt.key);
                      }}
                      accessibilityRole="button"
                      accessibilityLabel={opt.label}
                      style={({ pressed }) => [
                        styles.roomSegmentBtn,
                        active && { backgroundColor: theme.accent },
                        pressed && { opacity: 0.88 },
                      ]}
                    >
                      {renderRoomTabIcon(opt.icon, active ? theme.accentFg : theme.accent)}
                      {!compactRoomTabs ? (
                        <Text style={[styles.roomSegmentText, { color: active ? theme.accentFg : theme.text }]}>
                          {opt.label}
                        </Text>
                      ) : null}
                    </Pressable>
                  );
                })}
              </View>
            }
          />
          {(roomMode === 'voice' || roomMode === 'video') ? (
            <View style={styles.comingSoonCenter}>
              <View style={[styles.comingSoonPill, { backgroundColor: theme.accentSoft, borderColor: theme.border }]}>
                <Text style={[styles.comingSoonPillText, { color: theme.accent }]}>{t('rooms.comingSoon.title')}</Text>
              </View>
              <Text style={[styles.comingSoonBody, { color: theme.textSecondary }]}>
                {roomMode === 'voice'
                  ? isZh
                    ? '语音房即将上线。'
                    : 'Voice rooms are coming soon.'
                  : isZh
                    ? '视频房即将上线。'
                    : 'Video rooms are coming soon.'}
              </Text>
            </View>
          ) : (
            <View style={[styles.companionCard, { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg }]}>
              <Text style={[styles.companionTitle, { color: theme.roomsCardTitle }]}>
                {isZh ? 'Circle AI Companion' : 'Circle AI Companion'}
              </Text>
              <Text style={[styles.companionSub, { color: theme.roomsCardSub }]}>
                {isZh
                  ? '它会浏览你的聊天记录并返回相关片段。'
                  : 'It scans your chats and returns relevant snippets with memory.'}
              </Text>
              <TextInput
                value={companionPrompt}
                onChangeText={setCompanionPrompt}
                placeholder={isZh ? '问点什么，例如：我上周和谁聊了出行计划？' : 'Ask anything, e.g. What did I discuss about travel last week?'}
                placeholderTextColor={theme.textSecondary}
                multiline
                style={[
                  styles.companionInput,
                  { color: theme.text, borderColor: theme.borderSubtle, backgroundColor: theme.surfaceAlt },
                ]}
              />
              <Pressable
                style={({ pressed }) => [
                  styles.startBtn,
                  { backgroundColor: theme.accent },
                  (!companionPrompt.trim() || companionBusy) && { opacity: 0.6 },
                  pressed && { opacity: 0.88 },
                ]}
                onPress={() => void askCompanion()}
                disabled={!companionPrompt.trim() || companionBusy}
              >
                {companionBusy ? <ActivityIndicator color={theme.accentFg} /> : null}
                <Text style={[styles.startBtnText, { color: theme.accentFg }]}>
                  {companionBusy ? (isZh ? '搜索中…' : 'Searching…') : (isZh ? '询问 Companion' : 'Ask Companion')}
                </Text>
              </Pressable>
              {companionAnswer ? (
                <View style={[styles.companionAnswerBox, { borderColor: theme.borderSubtle, backgroundColor: theme.surfaceAlt }]}>
                  <Text style={[styles.companionAnswerText, { color: theme.text }]}>{companionAnswer}</Text>
                </View>
              ) : null}
              {companionEvidence.length ? (
                <View style={styles.companionEvidenceWrap}>
                  {companionEvidence.slice(0, 5).map((ev, idx) => (
                    <View key={`${ev.source.id}-${idx}`} style={[styles.companionEvidenceItem, { borderColor: theme.borderSubtle }]}>
                      <Text style={[styles.companionEvidenceSource, { color: theme.accent }]}>
                        {ev.source.title}
                      </Text>
                      <Text style={[styles.companionEvidenceText, { color: theme.textSecondary }]} numberOfLines={3}>
                        {ev.text}
                      </Text>
                    </View>
                  ))}
                </View>
              ) : null}
              {companionMemory.length ? (
                <View style={styles.companionMemoryWrap}>
                  <Text style={[styles.companionMemoryTitle, { color: theme.roomsMuted }]}>
                    {isZh ? '最近记忆' : 'Recent memory'}
                  </Text>
                  {companionMemory.slice(0, 4).map((m, idx) => (
                    <Pressable
                      key={`${m.createdAt}-${idx}`}
                      style={[styles.companionMemoryItem, { borderColor: theme.borderSubtle }]}
                      onPress={() => setCompanionPrompt(m.query)}
                    >
                      <Text style={[styles.companionMemoryQ, { color: theme.text }]} numberOfLines={1}>
                        {m.query}
                      </Text>
                      <Text style={[styles.companionMemoryA, { color: theme.textSecondary }]} numberOfLines={2}>
                        {m.answer}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
          )}
        </ScrollView>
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
  roomSegmentTrack: {
    minHeight: 32,
    borderRadius: 8,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
    gap: 2,
  },
  roomSegmentBtn: {
    minHeight: 28,
    minWidth: 28,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  roomSegmentText: { fontSize: 12, fontWeight: '700', letterSpacing: 0.15 },
  comingSoonWrap: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 0,
    paddingBottom: 132,
  },
  comingSoonCenter: {
    flex: 1,
    minHeight: 320,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 16,
    paddingVertical: 32,
  },
  comingSoonPill: {
    paddingHorizontal: 18,
    paddingVertical: 10,
    borderRadius: 999,
    borderWidth: 1,
  },
  comingSoonPillText: { fontSize: 15, fontWeight: '800', letterSpacing: 0.4 },
  comingSoonBody: { fontSize: 14, fontWeight: '600', textAlign: 'center', maxWidth: 320, lineHeight: 20 },
  companionCard: {
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 12,
    gap: 10,
  },
  companionTitle: { fontSize: 16, fontWeight: '800' },
  companionSub: { fontSize: 13, fontWeight: '500' },
  companionInput: {
    borderWidth: 1,
    borderRadius: 10,
    minHeight: 84,
    paddingHorizontal: 12,
    paddingVertical: 10,
    textAlignVertical: 'top',
    fontSize: 14,
    fontWeight: '500',
  },
  companionAnswerBox: {
    borderWidth: 1,
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 10,
  },
  companionAnswerText: { fontSize: 13, fontWeight: '600', lineHeight: 18 },
  companionEvidenceWrap: { gap: 8 },
  companionEvidenceItem: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  companionEvidenceSource: { fontSize: 12, fontWeight: '800' },
  companionEvidenceText: { fontSize: 12, fontWeight: '500' },
  companionMemoryWrap: { gap: 7, marginTop: 4 },
  companionMemoryTitle: { fontSize: 12, fontWeight: '800' },
  companionMemoryItem: {
    borderWidth: 1,
    borderRadius: 9,
    paddingHorizontal: 10,
    paddingVertical: 8,
    gap: 4,
  },
  companionMemoryQ: { fontSize: 12, fontWeight: '700' },
  companionMemoryA: { fontSize: 12, fontWeight: '500' },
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
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroDot: { width: 7, height: 7, borderRadius: 999 },
  heroText: { fontWeight: '700', fontSize: 12, letterSpacing: 0.2 },
  startBtn: {
    borderRadius: 8,
    minHeight: 46,
    flexDirection: 'row',
    gap: 8,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 14,
  },
  startBtnText: { fontWeight: '800', fontSize: 14 },
  muted: { fontWeight: '600' },
  errorBox: {
    marginTop: 10,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: { fontWeight: '700' },
  emptyCard: {
    marginTop: 10,
    borderRadius: 8,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
    gap: 6,
  },
  emptyTitle: { fontWeight: '800' },
  card: {
    borderRadius: 10,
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
    borderRadius: 7,
    alignItems: 'center',
    justifyContent: 'center',
  },
  joinBtnText: { fontWeight: '800', fontSize: 13 },
  chatBtn: {
    minWidth: 94,
    minHeight: 40,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 10,
  },
  chatBtnText: { fontWeight: '700', fontSize: 12 },
});
