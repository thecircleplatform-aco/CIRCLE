import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { setImmersiveVoiceCall, useNavigationStore } from '../../hooks/useNavigationStore';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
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
  fetchActiveVideoRoomsApi,
  fetchActiveVoiceRoomsApi,
  joinVideoRoomApi,
  joinVoiceRoomApi,
  leaveVideoRoomApi,
  leaveVoiceRoomApi,
  listPrivateDmChatsApi,
  listUserGroupsApi,
  startVideoRoomApi,
  startVoiceRoomApi,
  type DiscoverCircle,
  type LiveVideoRoom,
  type LiveVoiceRoom,
} from '../../lib/circleSpacesApi';
import { ensureSession, refreshAccessTokenIfStale, setMemoryAccessToken } from '../../lib/circleSession';
import {
  joinVoiceSignalingRoom,
  leaveVoiceSignalingRoom,
  subscribeVoicePresence,
  voiceSignalingRoomIdForCall,
} from '../../lib/voiceRoomSignaling';
import { AppScreenHeader } from '../../components/AppScreenHeader';
import { AppListStateBlock } from '../../components/ui/AppListStateBlock';
import VoiceRoomComponent from '../../components/voice/VoiceRoomComponent';
import {
  createDirectRealtimeVoiceRoom,
  joinOrCreateCircleRealtimeSession,
  hasRealtimeVoiceWorkerUrl,
  joinRealtimeVoiceRoom,
  leaveRealtimeVoiceRoom,
  prefetchRealtimeVoiceWorkerUrl,
} from '../../lib/realtimeVoiceApi';
import { ringDmVoiceInvite } from '../../lib/dmVoiceApi';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { humanizeCircleFetchError } from '../../lib/circleNetworkError';
import { fetchMessages, type ServerMessage } from '../../lib/circleMessagesApi';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Bot, Home, Megaphone, Mic, Plus, Video } from 'lucide-react-native';
import { useAuthStore } from '../../hooks/useAuthStore';
import { resolveAbsoluteCircleMediaUrl } from '../../lib/circleApiEnv';

type Props = {
  /** Opens the circle’s text chat (not the voice call UI). */
  onOpenCircleChat?: (targetId: string) => void;
};

type ActiveLiveCall = {
  /** Empty when this is a 1:1 RealtimeKit call (no SQLite voice_rooms row). */
  roomId: string;
  meetingId: string;
  authToken: string;
  /** Present for circle/group voice rooms — used in invite deep links. */
  circleId?: string | null;
  /** Voice room spotlight host (Circle user UUID). Omit for callee-only DM joins. */
  hostUserId?: string | null;
  /** 'voice' (audio-only) | 'video' (camera + mic). Drives `VoiceRoomComponent.mode`. */
  callKind?: 'voice' | 'video';
};

const MAX_ROOM_PARTICIPANTS = 5;
const MAX_VIDEO_ROOM_PARTICIPANTS = 8;
const PENDING_VOICE_INVITE_SESSION_KEY = 'circle_pending_voice_invite_v1';
const AVATAR_GRID_COLS = 4;
const AVATAR_GRID_ROWS = 3;

function hasCjk(text: string): boolean {
  return /[\u3040-\u30ff\u3400-\u9fff\uf900-\ufaff]/.test(text);
}

function inferRoomLang(room: LiveVoiceRoom): 'cn' | 'en' | 'mixed' {
  const blob = `${room.title} ${room.circleTitle}`;
  const cjk = hasCjk(blob);
  const latin = /[a-zA-Z]{2,}/.test(blob);
  if (cjk && latin) return 'mixed';
  if (cjk) return 'cn';
  return 'en';
}

function roomPassesLangFilter(room: LiveVoiceRoom, filter: 'all' | 'cn' | 'en' | 'global'): boolean {
  if (filter === 'all' || filter === 'global') return true;
  const kind = inferRoomLang(room);
  if (filter === 'cn') return kind === 'cn' || kind === 'mixed';
  if (filter === 'en') return kind === 'en' || kind === 'mixed';
  return true;
}

function initialsFromDisplayName(name: string): string {
  const t = String(name || '').trim();
  if (!t) return '?';
  const parts = t.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return `${parts[0][0] ?? ''}${parts[1][0] ?? ''}`.toUpperCase() || '?';
  return t.slice(0, 2).toUpperCase();
}

function sortCirclesForCreateFlow(rows: DiscoverCircle[], isZh: boolean): DiscoverCircle[] {
  const mainTitle = isZh ? '主广场 · 公开' : 'Main · public';
  const withoutMain = rows.filter((c) => c.circleId !== 'main');
  const mainFromApi = rows.find((c) => c.circleId === 'main');
  const main: DiscoverCircle =
    mainFromApi ??
    ({
      circleId: 'main',
      slug: 'main',
      title: mainTitle,
      chatId: '',
      memberCount: 0,
      lastActivityAt: 0,
      isMember: true,
      iconUrl: null,
      bannerUrl: null,
      rulesText: null,
    } as DiscoverCircle);
  const rest = withoutMain
    .filter((c) => Boolean(c.circleId) && c.isMember)
    .sort((a, b) => {
      const pa = a.circleId === 'hatchcore' ? 0 : 1;
      const pb = b.circleId === 'hatchcore' ? 0 : 1;
      if (pa !== pb) return pa - pb;
      return String(a.title).localeCompare(String(b.title));
    });
  return [main, ...rest];
}
const VOICE_WORKER_SETUP_HINT =
  'Voice calling is not configured yet. Your host can expose the Worker URL via the Circle API (`GET /api/public/client-features`), or add EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to client/.env for local builds.';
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
  await Promise.all(
    list
      .filter((r) => Boolean(r.roomId))
      .map((r) =>
        joinVoiceSignalingRoom(userId, r.roomId, accessToken).catch((e) => {
          console.warn('[voice rooms] signaling join', e);
        })
      )
  );
}

export default function RoomsScreen({ onOpenCircleChat }: Props) {
  const { theme, mode } = useShellTheme();
  const { lang, t } = useAppUiLocale();
  const { width, height } = useWindowDimensions();
  const isZh = lang === 'zh';
  const compactRoomTabs = width < 430;
  const companionMinHeight = Math.max(360, Math.floor(height * 0.58));
  const { session } = useAuthStore();
  const nav = useNavigationStore();
  const lastDmDirectSeq = useRef(0);
  const lastCalleeSeq = useRef(0);
  const [rooms, setRooms] = useState<LiveVoiceRoom[]>([]);
  const [videoRooms, setVideoRooms] = useState<LiveVideoRoom[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  const [roomMode, setRoomMode] = useState<RoomMode>(() => {
    if (Platform.OS === 'web' && typeof window !== 'undefined') {
      const path = window.location.pathname.replace(/\/$/, '').toLowerCase();
      if (path === '/rooms/video') return 'video';
      if (path === '/rooms/companion') return 'companion';
    }
    return 'voice';
  });
  /** Live peers in Socket.IO `/voice` room (signaling), keyed by `roomId`. */
  const [liveByRoom, setLiveByRoom] = useState<Record<string, number>>({});
  /** Rooms we have received real-time presence for; prefer this over stale snapshot counts. */
  const [presenceSeenByRoom, setPresenceSeenByRoom] = useState<Record<string, boolean>>({});
  const [activeCall, setActiveCall] = useState<ActiveLiveCall | null>(null);
  const [voiceWorkerReady, setVoiceWorkerReady] = useState(() => hasRealtimeVoiceWorkerUrl());
  useEffect(() => {
    let alive = true;
    void (async () => {
      await prefetchRealtimeVoiceWorkerUrl();
      if (!alive) return;
      setVoiceWorkerReady(hasRealtimeVoiceWorkerUrl());
    })();
    return () => {
      alive = false;
    };
  }, []);
  const [companionPrompt, setCompanionPrompt] = useState('');
  const [companionBusy, setCompanionBusy] = useState(false);
  const [companionAnswer, setCompanionAnswer] = useState('');
  const [companionEvidence, setCompanionEvidence] = useState<Array<{ source: CompanionChatSource; text: string; sentAt: number }>>([]);
  const [companionMemory, setCompanionMemory] = useState<CompanionMemoryEntry[]>([]);
  const [voiceLangFilter, setVoiceLangFilter] = useState<'all' | 'cn' | 'en' | 'global'>('all');
  const [createWizardOpen, setCreateWizardOpen] = useState(false);
  const [createCircleChoices, setCreateCircleChoices] = useState<DiscoverCircle[]>([]);
  const [createChoicesBusy, setCreateChoicesBusy] = useState(false);
  const [selectedCreateCircleId, setSelectedCreateCircleId] = useState<string>('main');
  const [selectedCreateRoomKind, setSelectedCreateRoomKind] = useState<'voice' | 'video'>('voice');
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

  const load = useCallback(async () => {
    await refreshAccessTokenIfStale();
    const s = await ensureSession();
    setMemoryAccessToken(s.accessToken ?? null);
    const [voiceList, videoList] = await Promise.all([
      fetchActiveVoiceRoomsApi(s.userId, { limit: 20 }),
      fetchActiveVideoRoomsApi(s.userId, { limit: 20 }).catch((e) => {
        /** Older servers don't have /api/video-rooms yet — log + show empty. */
        console.warn('[video rooms] fetch active', e);
        return [] as LiveVideoRoom[];
      }),
    ]);
    setRooms(voiceList);
    setVideoRooms(videoList);
    await syncVoiceSignalingForRooms(s.userId, s.accessToken ?? null, [...voiceList, ...videoList]);
  }, []);

  const leaveEntireCall = useCallback(
    async (call: ActiveLiveCall) => {
      try {
        await leaveRealtimeVoiceRoom(call.meetingId);
      } catch {
        /* */
      }
      try {
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const sigRoom = voiceSignalingRoomIdForCall(call.roomId, call.meetingId);
        await leaveVoiceSignalingRoom(s.userId, sigRoom);
        if (call.roomId) {
          if (call.callKind === 'video') {
            await leaveVideoRoomApi(s.userId, call.roomId);
          } else {
            await leaveVoiceRoomApi(s.userId, call.roomId);
          }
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

  const closeCreateWizard = useCallback(() => {
    setCreateWizardOpen(false);
    setCreateCircleChoices([]);
    setCreateChoicesBusy(false);
    setSelectedCreateCircleId('main');
    setSelectedCreateRoomKind('voice');
  }, []);

  useEffect(() => {
    if (roomMode !== 'voice' && roomMode !== 'video') closeCreateWizard();
  }, [roomMode, closeCreateWizard]);

  const prepareCreateCircles = useCallback(async () => {
    setCreateChoicesBusy(true);
    try {
      await refreshAccessTokenIfStale();
      const s = await ensureSession();
      setMemoryAccessToken(s.accessToken ?? null);
      const rows = await discoverCirclesApi(s.userId, { limit: 80 });
      const sorted = sortCirclesForCreateFlow(rows, isZh);
      setCreateCircleChoices(sorted);
      setSelectedCreateCircleId((prev) => {
        if (sorted.some((c) => c.circleId === prev)) return prev;
        return sorted[0]?.circleId || 'main';
      });
    } catch (e) {
      console.warn('[rooms] circles for create', e);
      Alert.alert(
        isZh ? '加载失败' : 'Could not load',
        isZh ? '无法读取你的圈子列表。请下拉刷新后重试。' : 'Could not load circles. Pull to refresh and try again.'
      );
      closeCreateWizard();
    } finally {
      setCreateChoicesBusy(false);
    }
  }, [closeCreateWizard, isZh]);

  const beginVoiceRoom = useCallback(
    async (callTitle: string, circleId: string) => {
      setStartBusy(true);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const cid = String(circleId || 'main').trim() || 'main';
        const created = await startVoiceRoomApi(s.userId, cid);
        try {
          await joinVoiceSignalingRoom(s.userId, created.roomId, s.accessToken ?? null);
        } catch (e) {
          console.warn('[voice rooms] signaling after start', e);
        }
        const live = await joinOrCreateCircleRealtimeSession({
          title: callTitle.trim() || created.title,
          circleId: created.circleId,
          kind: 'voice',
        });
        setActiveCall({
          roomId: created.roomId,
          meetingId: live.meetingId,
          authToken: live.authToken,
          circleId: created.circleId,
          hostUserId: created.hostUserId || s.userId,
          callKind: 'voice',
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

  const beginVideoRoom = useCallback(
    async (callTitle: string, circleId: string) => {
      setStartBusy(true);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const cid = String(circleId || 'main').trim() || 'main';
        const created = await startVideoRoomApi(s.userId, cid);
        try {
          await joinVoiceSignalingRoom(s.userId, created.roomId, s.accessToken ?? null);
        } catch (e) {
          console.warn('[video rooms] signaling after start', e);
        }
        const live = await joinOrCreateCircleRealtimeSession({
          title: callTitle.trim() || created.title,
          circleId: created.circleId,
          kind: 'video',
        });
        setActiveCall({
          roomId: created.roomId,
          meetingId: live.meetingId,
          authToken: live.authToken,
          circleId: created.circleId,
          hostUserId: created.hostUserId || s.userId,
          callKind: 'video',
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

  const startRoomFromCreateForm = useCallback(
    async () => {
      const kind = selectedCreateRoomKind;
      const circle =
        createCircleChoices.find((entry) => entry.circleId === selectedCreateCircleId) ??
        createCircleChoices[0] ??
        null;
      if (!circle) return;
      closeCreateWizard();
      const titleVoice = isZh ? `${circle.title || '圈子'} · 语音房` : `${circle.title || 'Circle'} voice room`;
      const titleVideo = isZh ? `${circle.title || '圈子'} · 视频房` : `${circle.title || 'Circle'} video room`;
      if (kind === 'video') {
        await beginVideoRoom(titleVideo, circle.circleId);
      } else {
        await beginVoiceRoom(titleVoice, circle.circleId);
      }
    },
    [beginVideoRoom, beginVoiceRoom, closeCreateWizard, createCircleChoices, selectedCreateCircleId, selectedCreateRoomKind, isZh]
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
        await refreshAccessTokenIfStale();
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
        setActiveCall({
          roomId: '',
          meetingId: live.meetingId,
          authToken: live.authToken,
          hostUserId: s.userId,
        });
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
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const live = await joinRealtimeVoiceRoom(meetingId);
        setActiveCall({ roomId: '', meetingId: live.meetingId, authToken: live.authToken, hostUserId: null });
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        setStartBusy(false);
      }
    },
    [voiceWorkerReady, activeCall, t, isZh]
  );

  const openCreateRoomWizard = useCallback((kind: 'voice' | 'video' = 'voice') => {
    setSelectedCreateRoomKind(kind);
    setCreateCircleChoices([]);
    setSelectedCreateCircleId('main');
    setCreateWizardOpen(true);
    void prepareCreateCircles();
  }, [prepareCreateCircles]);

  useEffect(() => {
    setImmersiveVoiceCall(Boolean(activeCall));
    return () => setImmersiveVoiceCall(false);
  }, [activeCall]);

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
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const isVideo = room.kind === 'video';
        const maxCap = isVideo ? MAX_VIDEO_ROOM_PARTICIPANTS : MAX_ROOM_PARTICIPANTS;
        if (!room.joinedByMe) {
          if (room.participantCount >= maxCap) {
            throw new Error(
              isVideo
                ? `This video room already has ${MAX_VIDEO_ROOM_PARTICIPANTS} participants.`
                : `This call already has ${MAX_ROOM_PARTICIPANTS} participants.`
            );
          }
          if (isVideo) {
            await joinVideoRoomApi(s.userId, room.roomId);
          } else {
            await joinVoiceRoomApi(s.userId, room.roomId);
          }
        }
        try {
          await joinVoiceSignalingRoom(s.userId, room.roomId, s.accessToken ?? null);
        } catch (e) {
          console.warn('[voice rooms] signaling join', e);
        }
        const live = await joinRealtimeVoiceRoom({
          circleId: room.circleId,
          kind: isVideo ? 'video' : 'voice',
        });
        setActiveCall({
          roomId: room.roomId,
          meetingId: live.meetingId,
          authToken: live.authToken,
          circleId: room.circleId,
          hostUserId: room.hostUserId || null,
          callKind: isVideo ? 'video' : 'voice',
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

  const joinFromInviteByCircle = useCallback(
    async (circleId: string) => {
      setStartBusy(true);
      setError(null);
      try {
        if (!voiceWorkerReady) {
          throw new Error(VOICE_WORKER_SETUP_HINT);
        }
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const list = await fetchActiveVoiceRoomsApi(s.userId);
        const room = list.find((r) => r.circleId === circleId);
        if (!room) {
          throw new Error(
            isZh ? '未找到该圈的活跃语音房，或会话已结束。' : 'No active voice room found for that circle.'
          );
        }
        await joinAndEnterCall(room);
      } catch (e) {
        setError(humanizeCircleFetchError(e, t));
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, isZh, joinAndEnterCall, t, voiceWorkerReady]
  );

  const inviteFxLock = useRef(false);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    const params = new URLSearchParams(window.location.search);
    const voiceJoin = params.get('voiceJoin')?.trim();
    const voiceCircle = params.get('voiceCircle')?.trim();
    if (!voiceJoin && !voiceCircle) return;
    try {
      sessionStorage.setItem(
        PENDING_VOICE_INVITE_SESSION_KEY,
        JSON.stringify({ meeting: voiceJoin || '', circle: voiceCircle || '' })
      );
    } catch {
      /* */
    }
    try {
      const u = new URL(window.location.href);
      u.searchParams.delete('voiceJoin');
      u.searchParams.delete('voiceCircle');
      const qs = u.searchParams.toString();
      window.history.replaceState({}, '', u.pathname + (qs ? `?${qs}` : '') + u.hash);
    } catch {
      /* */
    }
  }, []);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!voiceWorkerReady || activeCall || startBusy || busyRoomId) return;
    if (inviteFxLock.current) return;
    let raw: string | null = null;
    try {
      raw = sessionStorage.getItem(PENDING_VOICE_INVITE_SESSION_KEY);
    } catch {
      return;
    }
    if (!raw) return;
    let meeting = '';
    let circle = '';
    try {
      const parsed = JSON.parse(raw) as { meeting?: string; circle?: string };
      meeting = String(parsed.meeting || '').trim();
      circle = String(parsed.circle || '').trim();
    } catch {
      try {
        sessionStorage.removeItem(PENDING_VOICE_INVITE_SESSION_KEY);
      } catch {
        /* */
      }
      return;
    }
    if (!meeting && !circle) {
      try {
        sessionStorage.removeItem(PENDING_VOICE_INVITE_SESSION_KEY);
      } catch {
        /* */
      }
      return;
    }
    try {
      sessionStorage.removeItem(PENDING_VOICE_INVITE_SESSION_KEY);
    } catch {
      /* */
    }
    inviteFxLock.current = true;
    void (async () => {
      try {
        if (meeting) {
          await joinDmMeetingAsCallee(meeting);
        } else if (circle) {
          await joinFromInviteByCircle(circle);
        }
      } finally {
        inviteFxLock.current = false;
      }
    })();
  }, [
    voiceWorkerReady,
    activeCall,
    startBusy,
    busyRoomId,
    joinDmMeetingAsCallee,
    joinFromInviteByCircle,
  ]);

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
            setPresenceSeenByRoom((prev) => ({ ...prev, [p.roomId]: true }));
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

  useEffect(() => {
    if (nav.activeTab !== 'rooms') return;
    if (roomMode !== 'voice' && roomMode !== 'video') return;
    const id = setInterval(() => {
      void load();
    }, 20000);
    return () => clearInterval(id);
  }, [nav.activeTab, roomMode, load]);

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

  const langFilteredRooms = useMemo(
    () => rooms.filter((r) => roomPassesLangFilter(r, voiceLangFilter)),
    [rooms, voiceLangFilter]
  );

  const hostedRooms = useMemo(() => {
    const uid = session?.userId;
    if (!uid) return [] as LiveVoiceRoom[];
    return langFilteredRooms.filter((r) => r.hostUserId === uid);
  }, [langFilteredRooms, session?.userId]);

  const discoverRooms = useMemo(() => {
    const uid = session?.userId;
    return langFilteredRooms.filter((r) => !uid || r.hostUserId !== uid);
  }, [langFilteredRooms, session?.userId]);

  const langFilteredVideoRooms = useMemo(
    () => videoRooms.filter((r) => roomPassesLangFilter(r, voiceLangFilter)),
    [videoRooms, voiceLangFilter]
  );

  const hostedVideoRooms = useMemo(() => {
    const uid = session?.userId;
    if (!uid) return [] as LiveVideoRoom[];
    return langFilteredVideoRooms.filter((r) => r.hostUserId === uid);
  }, [langFilteredVideoRooms, session?.userId]);

  const discoverVideoRooms = useMemo(() => {
    const uid = session?.userId;
    return langFilteredVideoRooms.filter((r) => !uid || r.hostUserId !== uid);
  }, [langFilteredVideoRooms, session?.userId]);

  const renderModeStrip = useCallback(
    (tone: 'voice' | 'shell') => {
      const accent = theme.accent;
      const muted = theme.textSecondary;
      return (
        <View style={[vodStyles.modeStrip, tone === 'voice' && { marginBottom: 8 }]}>
          {roomOptions.map((opt) => {
            const active = roomMode === opt.key;
            const showLabel = !compactRoomTabs || active;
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
                  vodStyles.modeStripBtn,
                  { borderColor: theme.borderSubtle },
                  active && {
                    borderColor: tone === 'voice' ? `${theme.accent}73` : theme.border,
                    backgroundColor: tone === 'voice' ? theme.accentSoft : theme.surface2,
                  },
                  pressed && { opacity: 0.88 },
                ]}
              >
                {renderRoomTabIcon(opt.icon, active ? accent : muted)}
                {showLabel ? (
                  <Text style={[vodStyles.modeStripLabel, { color: active ? accent : muted }]}>{opt.label}</Text>
                ) : null}
              </Pressable>
            );
          })}
        </View>
      );
    },
    [
      compactRoomTabs,
      pushRoomsSubPath,
      renderRoomTabIcon,
      roomMode,
      roomOptions,
      theme.accent,
      theme.accentSoft,
      theme.border,
      theme.borderSubtle,
      theme.surface2,
      theme.textSecondary,
    ]
  );

  const renderCompanionBody = () => (
    <View
      style={[
        styles.companionCard,
        { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg, minHeight: companionMinHeight },
      ]}
    >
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
              <Text style={[styles.companionEvidenceSource, { color: theme.accent }]}>{ev.source.title}</Text>
              <Text style={[styles.companionEvidenceText, { color: theme.textSecondary }]} numberOfLines={3}>
                {ev.text}
              </Text>
            </View>
          ))}
        </View>
      ) : null}
      {companionMemory.length ? (
        <View style={styles.companionMemoryWrap}>
          <Text style={[styles.companionMemoryTitle, { color: theme.roomsMuted }]}>{isZh ? '最近记忆' : 'Recent memory'}</Text>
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
  );

  const slotSize = Math.min(40, Math.floor((width - 64 - 18) / 4));

  const renderVoiceRoomCard = useCallback(
    (room: LiveVoiceRoom, opts: { showHostBadge?: boolean }) => {
      const roomCap = room.kind === 'video' ? MAX_VIDEO_ROOM_PARTICIPANTS : MAX_ROOM_PARTICIPANTS;
      const socketN = liveByRoom[room.roomId];
      const hasLivePresence = Boolean(presenceSeenByRoom[room.roomId]);
      const displayCount = hasLivePresence
        ? Math.max(0, Number(socketN ?? 0))
        : Math.max(room.participantCount, typeof socketN === 'number' ? socketN : 0);
      const roomIsFull = displayCount >= roomCap;
      const busy = busyRoomId === room.roomId;
      const canJoin = voiceWorkerReady && (room.joinedByMe || !roomIsFull);
      const rk = inferRoomLang(room);
      const tag = rk === 'cn' ? '#中文' : rk === 'en' ? '#English' : '#Mixed';
      const filled = Math.min(AVATAR_GRID_COLS * AVATAR_GRID_ROWS, Math.max(1, displayCount));
      const fillPalette = ['#1d4ed8', '#0d9488', '#b45309', '#6d28d9', '#15803d'] as const;
      let h = 0;
      for (let i = 0; i < room.roomId.length; i++) h = (h * 31 + room.roomId.charCodeAt(i)) >>> 0;
      const fillHex = fillPalette[h % fillPalette.length];
      return (
        <View
          key={`${opts.showHostBadge ? 'h' : 'd'}-${room.roomId}`}
          style={[
            vodStyles.roomCard,
            { borderColor: theme.roomsCardBorder, backgroundColor: theme.roomsCardBg },
          ]}
        >
          <Pressable
            onPress={() => {
              if (canJoin && !busy) void joinAndEnterCall(room);
            }}
            disabled={busy || !canJoin}
            style={({ pressed }) => [
              pressed && canJoin && !busy ? { opacity: 0.92 } : null,
              (!canJoin || busy) && { opacity: 0.55 },
            ]}
          >
            <View
              style={[
                vodStyles.roomCardGrid,
                {
                  backgroundColor:
                    mode === 'dark' ? 'rgba(255, 255, 255, 0.05)' : 'rgba(15, 23, 42, 0.06)',
                  borderWidth: StyleSheet.hairlineWidth,
                  borderColor: theme.borderSubtle,
                },
              ]}
            >
              {Array.from({ length: AVATAR_GRID_COLS * AVATAR_GRID_ROWS }).map((_, i) => {
                const active = i < filled;
                const preview = active ? room.participantPreviews?.[i] : undefined;
                const isHost = Boolean(preview?.userId && preview.userId === room.hostUserId);
                const ring = isHost
                  ? { borderWidth: 2, borderColor: theme.accent }
                  : {
                      borderWidth: StyleSheet.hairlineWidth,
                      borderColor: active ? theme.borderSubtle : 'transparent',
                    };
                if (!active) {
                  return (
                    <View
                      key={i}
                      style={[
                        vodStyles.avatarCell,
                        {
                          width: slotSize,
                          height: slotSize,
                          borderRadius: slotSize / 2,
                          backgroundColor:
                            mode === 'dark' ? 'rgba(255, 255, 255, 0.04)' : 'rgba(15, 23, 42, 0.05)',
                          ...ring,
                        },
                      ]}
                    />
                  );
                }
                const avatarUri = preview?.avatarUrl
                  ? resolveAbsoluteCircleMediaUrl(preview.avatarUrl)
                  : null;
                return (
                  <View
                    key={i}
                    style={[
                      vodStyles.avatarCell,
                      {
                        width: slotSize,
                        height: slotSize,
                        borderRadius: slotSize / 2,
                        overflow: 'hidden',
                        ...ring,
                      },
                    ]}
                  >
                    {avatarUri ? (
                      <Image
                        source={{ uri: avatarUri }}
                        style={{ width: slotSize, height: slotSize, borderRadius: slotSize / 2 }}
                        accessibilityLabel={preview?.displayName ?? 'Member'}
                      />
                    ) : preview ? (
                      <View
                        style={{
                          width: slotSize,
                          height: slotSize,
                          borderRadius: slotSize / 2,
                          backgroundColor: theme.accentSoft,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <Text
                          style={{
                            fontSize: Math.max(11, Math.floor(slotSize * 0.32)),
                            fontWeight: '800',
                            color: theme.accent,
                          }}
                        >
                          {initialsFromDisplayName(preview.displayName)}
                        </Text>
                      </View>
                    ) : (
                      <View
                        style={{
                          width: slotSize,
                          height: slotSize,
                          borderRadius: slotSize / 2,
                          backgroundColor: fillHex,
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}
                      >
                        <View
                          style={{
                            width: slotSize * 0.42,
                            height: slotSize * 0.42,
                            borderRadius: 999,
                            backgroundColor: 'rgba(255,255,255,0.32)',
                          }}
                        />
                      </View>
                    )}
                  </View>
                );
              })}
            </View>
            <View style={[vodStyles.roomCardFooter, { backgroundColor: theme.elevated }]}>
              <View style={{ flex: 1, paddingRight: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <Text style={[vodStyles.roomTag, { color: theme.roomsCardSub }]}>{tag}</Text>
                  {opts.showHostBadge ? (
                    <View style={[vodStyles.hostPill, { backgroundColor: theme.accentSoft, borderColor: theme.accent }]}>
                      <Text style={[vodStyles.hostPillText, { color: theme.accent }]}>{t('rooms.badge.host')}</Text>
                    </View>
                  ) : null}
                </View>
                <Text style={[vodStyles.roomTitle, { color: theme.roomsCardTitle }]} numberOfLines={2}>
                  {room.title?.trim() ? room.title : room.circleTitle}
                </Text>
              </View>
              <View style={vodStyles.roomMetaRight}>
                <Text style={[vodStyles.countText, { color: theme.text }]}>{displayCount}</Text>
                <Text style={[vodStyles.liveLabel, { color: theme.roomsListeners }]}>
                  {hasLivePresence ? t('rooms.card.participants') : isZh ? '同步中…' : 'Syncing…'}
                </Text>
              </View>
            </View>
          </Pressable>
          <View style={[vodStyles.cardChatRow, { backgroundColor: theme.elevated, borderTopColor: theme.borderSubtle }]}>
            <Pressable
              onPress={() => onOpenCircleChat?.(room.slug || room.circleId)}
              hitSlop={6}
              style={({ pressed }) => [vodStyles.cardChatLink, pressed && { opacity: 0.8 }]}
            >
              <Text style={[vodStyles.cardChatLinkText, { color: theme.accent }]}>{isZh ? '圈子聊天' : 'Circle chat'}</Text>
            </Pressable>
          </View>
          {busy ? (
            <View style={vodStyles.busyOverlay} pointerEvents="auto">
              <ActivityIndicator color={theme.accent} />
            </View>
          ) : null}
        </View>
      );
    },
    [
      liveByRoom,
      busyRoomId,
      joinAndEnterCall,
      mode,
      onOpenCircleChat,
      isZh,
      slotSize,
      t,
      theme.accent,
      theme.accentSoft,
      theme.borderSubtle,
      theme.elevated,
      theme.roomsCardBg,
      theme.roomsCardBorder,
      theme.roomsCardSub,
      theme.roomsCardTitle,
      theme.text,
      theme.roomsListeners,
      voiceWorkerReady,
      presenceSeenByRoom,
    ]
  );

  if (activeCall) {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <VoiceRoomComponent
          authToken={activeCall.authToken}
          meetingId={activeCall.meetingId}
          signalingRoomId={voiceSignalingRoomIdForCall(activeCall.roomId, activeCall.meetingId)}
          circleId={activeCall.circleId}
          inviteLocaleZh={isZh}
          selfUserId={session?.userId ?? null}
          selfProfileImageUrl={resolveAbsoluteCircleMediaUrl(session?.avatarUrl ?? null)}
          hostUserId={activeCall.hostUserId ?? null}
          mode={activeCall.callKind === 'video' ? 'video' : 'voice'}
          onLeave={() => {
            void leaveEntireCall(activeCall);
          }}
        />
      </View>
    );
  }

  if (roomMode === 'companion') {
    return (
      <View style={{ flex: 1, backgroundColor: theme.bg }}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.comingSoonWrap}
          keyboardShouldPersistTaps="handled"
        >
          <AppScreenHeader title={t('nav.rooms')} style={{ paddingBottom: 8 }} />
          {renderModeStrip('shell')}
          {renderCompanionBody()}
        </ScrollView>
      </View>
    );
  }

  const voiceFilterChips: Array<{ key: typeof voiceLangFilter; label: string }> = [
    { key: 'all', label: isZh ? '语言' : 'Language' },
    { key: 'cn', label: 'CN' },
    { key: 'en', label: 'EN' },
    { key: 'global', label: 'G' },
  ];

  const roomsTabIsVoice = roomMode === 'voice';

  return (
    <>
      <ScrollView
      style={{ flex: 1, backgroundColor: theme.bg }}
      contentContainerStyle={vodStyles.pageScroll}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        roomMode === 'voice' || roomMode === 'video' ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={theme.accent}
            colors={[theme.accent]}
          />
        ) : undefined
      }
    >
      <AppScreenHeader
        title={t('nav.rooms')}
        subtitle={roomsTabIsVoice ? t('rooms.subtitle.voice') : t('rooms.subtitle.video')}
        end={
          <View style={vodStyles.headerActions}>
            <Pressable
              onPress={() =>
                Alert.alert(
                  isZh ? '公告' : 'Announcements',
                  isZh ? '暂无新公告。' : 'No announcements right now.',
                  [{ text: 'OK' }]
                )
              }
              style={({ pressed }) => [vodStyles.iconBtn, pressed && { opacity: 0.75 }]}
              accessibilityRole="button"
              accessibilityLabel={isZh ? '公告' : 'Announcements'}
            >
              <Megaphone size={22} color={theme.accent} strokeWidth={2} />
            </Pressable>
            {roomsTabIsVoice ? (
              <Pressable
                onPress={() => openCreateRoomWizard('voice')}
                disabled={startBusy || !voiceWorkerReady}
                style={({ pressed }) => [
                  vodStyles.createRoomBtn,
                  (!voiceWorkerReady || startBusy) && { opacity: 0.45 },
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={isZh ? '创建房间' : 'Create room'}
              >
                <Home size={22} color={theme.accent} strokeWidth={2} />
                <View style={[vodStyles.createPlus, { backgroundColor: theme.accent }]}>
                  <Plus size={11} color={theme.accentFg} strokeWidth={3.5} />
                </View>
              </Pressable>
            ) : (
              <Pressable
                onPress={() => openCreateRoomWizard('video')}
                disabled={startBusy || !voiceWorkerReady}
                style={({ pressed }) => [
                  vodStyles.createRoomBtn,
                  (!voiceWorkerReady || startBusy) && { opacity: 0.45 },
                  pressed && { opacity: 0.8 },
                ]}
                accessibilityRole="button"
                accessibilityLabel={isZh ? '创建视频房' : 'Create video room'}
              >
                <Video size={22} color={theme.accent} strokeWidth={2} />
                <View style={[vodStyles.createPlus, { backgroundColor: theme.accent }]}>
                  <Plus size={11} color={theme.accentFg} strokeWidth={3.5} />
                </View>
              </Pressable>
            )}
          </View>
        }
        style={{ paddingBottom: 4 }}
      />

      {renderModeStrip('voice')}

      {roomsTabIsVoice ? (
        <>
          {error ? (
            <View
              style={[
                vodStyles.alertBox,
                { borderColor: theme.errorBorder, backgroundColor: theme.errorBg },
              ]}
            >
              <Text style={[vodStyles.alertText, { color: theme.errorText }]}>{error}</Text>
            </View>
          ) : null}
          {!voiceWorkerReady && !error ? (
            <View
              style={[
                vodStyles.alertBox,
                { borderColor: theme.accentSoft, backgroundColor: theme.surface2 },
              ]}
            >
              <Text style={[vodStyles.alertText, { color: theme.accent }]}>{VOICE_WORKER_SETUP_HINT}</Text>
            </View>
          ) : null}

          {!error && langFilteredRooms.length === 0 ? (
            <View style={vodStyles.emptyWrap}>
              <AppListStateBlock
                kind="empty"
                layout="compact"
                title={t('rooms.empty.title')}
                subtitle={t('rooms.empty.hint')}
              />
            </View>
          ) : (
            <>
              <View style={vodStyles.sectionHead}>
                <View>
                  <Text style={[vodStyles.sectionTitle, { color: theme.text }]}>{t('rooms.section.yours')}</Text>
                  <View style={[vodStyles.sectionUnderline, { backgroundColor: theme.accent }]} />
                </View>
              </View>

              {hostedRooms.length === 0 ? (
                <Text style={[vodStyles.yoursEmpty, { color: theme.textMuted }]}>{t('rooms.yours.empty')}</Text>
              ) : (
                <View style={vodStyles.sectionCards}>
                  {hostedRooms.map((room) => renderVoiceRoomCard(room, { showHostBadge: true }))}
                </View>
              )}

              <View style={[vodStyles.sectionHead, { marginTop: 18 }]}>
                <View>
                  <Text style={[vodStyles.sectionTitle, { color: theme.text }]}>{t('rooms.section.discover')}</Text>
                  <View style={[vodStyles.sectionUnderline, { backgroundColor: theme.accent }]} />
                </View>
                <View style={vodStyles.filterRow}>
                  {voiceFilterChips.map((c) => {
                    const on = voiceLangFilter === c.key;
                    return (
                      <Pressable key={c.key} onPress={() => setVoiceLangFilter(c.key)} hitSlop={6}>
                        <Text style={[vodStyles.filterChip, { color: on ? theme.accent : theme.textSecondary }]}>{c.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View
                style={[
                  vodStyles.featureBanner,
                  {
                    borderWidth: 1,
                    borderColor: theme.borderSubtle,
                    backgroundColor: theme.roomsHeroBg,
                  },
                  Platform.OS === 'web'
                    ? ({
                        backgroundImage: `linear-gradient(125deg, ${theme.accentSoft} 0%, ${theme.surface2} 55%, ${theme.elevated} 100%)`,
                      } as object)
                    : null,
                ]}
              >
                <Text style={[vodStyles.featureBannerKicker, { color: theme.roomsMuted }]}>{isZh ? '精选' : 'Featured'}</Text>
                <Text style={[vodStyles.featureBannerTitle, { color: theme.roomsCardTitle }]}>Circle Live</Text>
                <Text style={[vodStyles.featureBannerSub, { color: theme.roomsSub }]}>
                  {isZh ? '发现你感兴趣的房间并加入。' : 'Browse rooms that match your language filter.'}
                </Text>
              </View>

              {discoverRooms.length === 0 ? (
                <Text style={[vodStyles.discoverOnlyEmpty, { color: theme.textMuted }]}>{t('rooms.discover.empty')}</Text>
              ) : null}

              <View style={vodStyles.sectionCards}>
                {discoverRooms.map((room) => renderVoiceRoomCard(room, { showHostBadge: false }))}
              </View>
            </>
          )}
        </>
      ) : (
        <>
          {error ? (
            <View
              style={[
                vodStyles.alertBox,
                { borderColor: theme.errorBorder, backgroundColor: theme.errorBg },
              ]}
            >
              <Text style={[vodStyles.alertText, { color: theme.errorText }]}>{error}</Text>
            </View>
          ) : null}
          {!voiceWorkerReady && !error ? (
            <View
              style={[
                vodStyles.alertBox,
                { borderColor: theme.accentSoft, backgroundColor: theme.surface2 },
              ]}
            >
              <Text style={[vodStyles.alertText, { color: theme.accent }]}>{VOICE_WORKER_SETUP_HINT}</Text>
            </View>
          ) : null}

          {!error && langFilteredVideoRooms.length === 0 ? (
            <View style={vodStyles.emptyWrap}>
              <AppListStateBlock
                kind="empty"
                layout="compact"
                title={t('rooms.video.empty.title')}
                subtitle={t('rooms.video.empty.hint')}
              />
            </View>
          ) : (
            <>
              <View style={vodStyles.sectionHead}>
                <View>
                  <Text style={[vodStyles.sectionTitle, { color: theme.text }]}>{t('rooms.section.yours')}</Text>
                  <View style={[vodStyles.sectionUnderline, { backgroundColor: theme.accent }]} />
                </View>
              </View>

              {hostedVideoRooms.length === 0 ? (
                <Text style={[vodStyles.yoursEmpty, { color: theme.textMuted }]}>{t('rooms.yours.empty')}</Text>
              ) : (
                <View style={vodStyles.sectionCards}>
                  {hostedVideoRooms.map((room) => renderVoiceRoomCard(room, { showHostBadge: true }))}
                </View>
              )}

              <View style={[vodStyles.sectionHead, { marginTop: 18 }]}>
                <View>
                  <Text style={[vodStyles.sectionTitle, { color: theme.text }]}>{t('rooms.section.discover')}</Text>
                  <View style={[vodStyles.sectionUnderline, { backgroundColor: theme.accent }]} />
                </View>
                <View style={vodStyles.filterRow}>
                  {voiceFilterChips.map((c) => {
                    const on = voiceLangFilter === c.key;
                    return (
                      <Pressable key={c.key} onPress={() => setVoiceLangFilter(c.key)} hitSlop={6}>
                        <Text style={[vodStyles.filterChip, { color: on ? theme.accent : theme.textSecondary }]}>{c.label}</Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>

              <View
                style={[
                  vodStyles.featureBanner,
                  {
                    borderWidth: 1,
                    borderColor: theme.borderSubtle,
                    backgroundColor: theme.roomsHeroBg,
                  },
                  Platform.OS === 'web'
                    ? ({
                        backgroundImage: `linear-gradient(125deg, ${theme.accentSoft} 0%, ${theme.surface2} 55%, ${theme.elevated} 100%)`,
                      } as object)
                    : null,
                ]}
              >
                <Text style={[vodStyles.featureBannerKicker, { color: theme.roomsMuted }]}>{isZh ? '精选' : 'Featured'}</Text>
                <Text style={[vodStyles.featureBannerTitle, { color: theme.roomsCardTitle }]}>Circle Live · Video</Text>
                <Text style={[vodStyles.featureBannerSub, { color: theme.roomsSub }]}>
                  {isZh ? '加入正在直播的视频房间。' : 'Browse live video rooms hosted by your Circles.'}
                </Text>
              </View>

              {discoverVideoRooms.length === 0 ? (
                <Text style={[vodStyles.discoverOnlyEmpty, { color: theme.textMuted }]}>{t('rooms.discover.empty')}</Text>
              ) : null}

              <View style={vodStyles.sectionCards}>
                {discoverVideoRooms.map((room) => renderVoiceRoomCard(room, { showHostBadge: false }))}
              </View>
            </>
          )}
        </>
      )}
      </ScrollView>

      <Modal
        visible={createWizardOpen}
        transparent
        animationType="fade"
        onRequestClose={closeCreateWizard}
      >
        <View style={vodStyles.createModalBackdrop}>
          <View style={[vodStyles.createModalCard, { backgroundColor: theme.surface, borderColor: theme.border }]}>
            <Text style={[vodStyles.createModalTitle, { color: theme.text }]}>
              {isZh ? '创建房间' : 'Create room'}
            </Text>
            <Text style={[vodStyles.createModalSub, { color: theme.textSecondary }]}>
              {selectedCreateRoomKind === 'video'
                ? isZh
                  ? '选择圈子并创建视频房。该房间会显示在对应圈子的直播列表中。'
                  : 'Pick a circle and create a video room for that community.'
                : isZh
                  ? '选择圈子并创建语音房。该房间会显示在对应圈子的房间列表中。'
                  : 'Pick a circle and create a voice room for that community.'}
            </Text>
            <View style={vodStyles.createKindRow}>
              {(['voice', 'video'] as const).map((kind) => {
                const selected = selectedCreateRoomKind === kind;
                return (
                  <Pressable
                    key={kind}
                    disabled={startBusy || createChoicesBusy}
                    onPress={() => setSelectedCreateRoomKind(kind)}
                    style={({ pressed }) => [
                      vodStyles.createKindChip,
                      {
                        borderColor: selected ? theme.accent : theme.borderSubtle,
                        backgroundColor: selected ? theme.accentSoft : theme.surfaceAlt,
                        opacity: startBusy || createChoicesBusy ? 0.65 : pressed ? 0.9 : 1,
                      },
                    ]}
                  >
                    {kind === 'video' ? (
                      <Video size={16} color={selected ? theme.accent : theme.textSecondary} strokeWidth={2.2} />
                    ) : (
                      <Mic size={16} color={selected ? theme.accent : theme.textSecondary} strokeWidth={2.2} />
                    )}
                    <Text
                      style={[
                        vodStyles.createKindChipText,
                        { color: selected ? theme.accent : theme.textSecondary },
                      ]}
                    >
                      {kind === 'video' ? (isZh ? '视频房' : 'Video room') : (isZh ? '语音房' : 'Voice room')}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
            <ScrollView style={vodStyles.createCircleScroll} keyboardShouldPersistTaps="handled">
              {createChoicesBusy ? (
                <View style={vodStyles.createPickerBusy}>
                  <ActivityIndicator color={theme.accent} />
                </View>
              ) : createCircleChoices.length === 0 ? (
                <Text style={{ color: theme.textSecondary, paddingVertical: 12, fontSize: 13 }}>
                  {isZh ? '请先加入圈子，再在圈子中开播。' : 'Join a circle first, then start a room for it.'}
                </Text>
              ) : (
                createCircleChoices.map((c) => {
                  const iconUri = c.iconUrl ? resolveAbsoluteCircleMediaUrl(c.iconUrl) : null;
                  const selected = selectedCreateCircleId === c.circleId;
                  return (
                    <Pressable
                      key={c.circleId}
                      disabled={startBusy}
                      onPress={() => setSelectedCreateCircleId(c.circleId)}
                      style={({ pressed }) => [
                        vodStyles.createCircleRow,
                        {
                          borderColor: selected ? theme.accent : theme.borderSubtle,
                          backgroundColor: selected ? theme.accentSoft : theme.surfaceAlt,
                          opacity: startBusy ? 0.55 : pressed ? 0.9 : 1,
                        },
                      ]}
                    >
                      <View style={[vodStyles.createCircleIcon, { borderColor: theme.border }]}>
                        {iconUri ? (
                          <Image source={{ uri: iconUri }} style={{ width: 40, height: 40, borderRadius: 10 }} />
                        ) : (
                          <Text style={{ fontWeight: '800', color: theme.accent, fontSize: 15 }}>
                            {initialsFromDisplayName(c.title)}
                          </Text>
                        )}
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={[vodStyles.createCircleTitle, { color: theme.text }]} numberOfLines={2}>
                          {c.title}
                        </Text>
                        {c.slug ? (
                          <Text style={[vodStyles.createCircleSlug, { color: theme.textSecondary }]} numberOfLines={1}>
                            {c.slug.startsWith('/') ? c.slug : `/${c.slug}`}
                          </Text>
                        ) : null}
                      </View>
                      {selectedCreateRoomKind === 'video' ? (
                        <Video size={18} color={theme.textMuted} strokeWidth={2} />
                      ) : (
                        <Mic size={18} color={theme.textMuted} strokeWidth={2} />
                      )}
                    </Pressable>
                  );
                })
              )}
            </ScrollView>
            <Pressable
              onPress={() => void startRoomFromCreateForm()}
              disabled={startBusy || createChoicesBusy || createCircleChoices.length === 0}
              style={({ pressed }) => [
                vodStyles.createModalPrimaryBtn,
                { backgroundColor: theme.accent },
                (startBusy || createChoicesBusy || createCircleChoices.length === 0) && { opacity: 0.55 },
                pressed && { opacity: 0.85 },
              ]}
            >
              {startBusy ? <ActivityIndicator color={theme.accentFg} /> : null}
              <Text style={[vodStyles.createModalPrimaryBtnText, { color: theme.accentFg }]}>
                {isZh ? '创建房间' : 'Create room'}
              </Text>
            </Pressable>
            <Pressable onPress={closeCreateWizard} style={vodStyles.createModalDismiss}>
              <Text style={[vodStyles.createModalDismissText, { color: theme.textSecondary }]}>
                {isZh ? '取消' : 'Cancel'}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const vodStyles = StyleSheet.create({
  pageScroll: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: Platform.OS === 'web' ? 28 : 96,
    flexGrow: 1,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  iconBtn: { padding: 4 },
  createRoomBtn: {
    width: 44,
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  createPlus: {
    position: 'absolute',
    right: 2,
    bottom: 2,
    width: 18,
    height: 18,
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  createModalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.55)',
    justifyContent: 'center',
    paddingHorizontal: 22,
    paddingVertical: 28,
  },
  createModalCard: {
    borderRadius: 18,
    padding: 18,
    borderWidth: 1,
    maxWidth: 420,
    alignSelf: 'center',
    width: '100%',
  },
  createModalTitle: {
    fontSize: 18,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  createModalSub: { fontSize: 13, fontWeight: '600', lineHeight: 19, marginTop: 6 },
  createKindRow: { marginTop: 14, marginBottom: 10, flexDirection: 'row', gap: 8 },
  createKindChip: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 40,
    borderRadius: 10,
    borderWidth: 1,
  },
  createKindChipText: { fontSize: 13, fontWeight: '800' },
  createModalDismiss: { alignItems: 'center', paddingTop: 14, paddingBottom: 4 },
  createModalDismissText: { fontSize: 14, fontWeight: '700' },
  createCircleScroll: { maxHeight: 420, marginTop: 8 },
  createPickerBusy: { paddingVertical: 20, alignItems: 'center', justifyContent: 'center' },
  createModalPrimaryBtn: {
    marginTop: 12,
    minHeight: 44,
    borderRadius: 10,
    flexDirection: 'row',
    gap: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 12,
  },
  createModalPrimaryBtnText: { fontSize: 14, fontWeight: '800' },
  createCircleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 11,
    paddingHorizontal: 12,
    borderRadius: 14,
    borderWidth: 1,
    marginBottom: 8,
  },
  createCircleIcon: {
    width: 44,
    height: 44,
    borderRadius: 11,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(148,163,184,0.12)',
  },
  createCircleTitle: { fontSize: 15, fontWeight: '800' },
  createCircleSlug: { fontSize: 12, fontWeight: '600', marginTop: 2 },
  modeStrip: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 12,
  },
  modeStripBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
  modeStripLabel: { fontSize: 12, fontWeight: '700' },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    marginBottom: 12,
    marginTop: 4,
  },
  sectionTitle: {
    fontSize: 17,
    fontWeight: '700',
    letterSpacing: 0.15,
  },
  sectionUnderline: {
    marginTop: 6,
    height: 2,
    width: 36,
    borderRadius: 1,
  },
  sectionCards: { marginBottom: 4 },
  yoursEmpty: { marginBottom: 14, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  discoverOnlyEmpty: { marginBottom: 12, fontSize: 13, fontWeight: '600', lineHeight: 19 },
  filterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    flexShrink: 1,
    flexWrap: 'wrap',
    justifyContent: 'flex-end',
  },
  filterChip: { fontSize: 13, fontWeight: '600' },
  featureBanner: {
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 14,
    marginBottom: 14,
    overflow: 'hidden',
  },
  featureBannerKicker: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  featureBannerTitle: {
    fontSize: 20,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  featureBannerSub: { fontSize: 13, fontWeight: '600', marginTop: 6, lineHeight: 18 },
  alertBox: {
    borderRadius: 10,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    marginBottom: 12,
  },
  alertText: { fontWeight: '700', fontSize: 13, lineHeight: 18 },
  emptyWrap: { marginTop: 8, marginBottom: 12 },
  roomCard: {
    borderRadius: 14,
    marginBottom: 12,
    overflow: 'hidden',
    borderWidth: 1,
    position: 'relative',
  },
  roomCardGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 8,
    paddingHorizontal: 12,
    paddingTop: 14,
    paddingBottom: 12,
  },
  avatarCell: { alignItems: 'center', justifyContent: 'center' },
  avatarSilhouette: {
    width: '46%',
    height: '46%',
    borderRadius: 999,
    opacity: 1,
  },
  hostPill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  hostPillText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.2 },
  roomCardFooter: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 12,
    paddingVertical: 12,
  },
  roomTag: { fontSize: 12, fontWeight: '600', marginBottom: 4 },
  roomTitle: { fontSize: 15, fontWeight: '700', lineHeight: 20 },
  roomMetaRight: { alignItems: 'flex-end', gap: 2 },
  liveLabel: { fontSize: 11, fontWeight: '600' },
  countText: { fontSize: 20, fontWeight: '800' },
  busyOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15,15,30,0.55)',
  },
  cardChatRow: {
    paddingHorizontal: 12,
    paddingBottom: 10,
    paddingTop: 0,
    borderTopWidth: StyleSheet.hairlineWidth,
  },
  cardChatLink: { alignSelf: 'flex-start', paddingVertical: 4 },
  cardChatLinkText: { fontSize: 12, fontWeight: '700' },
});

const styles = StyleSheet.create({
  roomSegmentTrack: {
    minHeight: 34,
    borderRadius: 10,
    flexDirection: 'row',
    alignItems: 'center',
    padding: 2,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 2,
  },
  roomSegmentBtn: {
    minHeight: 30,
    minWidth: 28,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 8,
    gap: 6,
  },
  roomSegmentText: { fontSize: 12, fontWeight: '600', letterSpacing: 0.1 },
  comingSoonWrap: {
    flexGrow: 1,
    paddingHorizontal: 16,
    paddingTop: 0,
    paddingBottom: Platform.OS === 'web' ? 24 : 92,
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
  wrap: { paddingHorizontal: 16, paddingTop: 0, paddingBottom: Platform.OS === 'web' ? 24 : 92, gap: 12 },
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
