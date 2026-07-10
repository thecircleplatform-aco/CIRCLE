import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';

import { useAuthStore } from '@/hooks/useAuthStore';
import { useAppUiLocale } from '@/contexts/AppUiLocaleContext';
import { resolveAbsoluteCircleMediaUrl } from '@/lib/circleApiEnv';
import {
  fetchActiveVideoRoomsApi,
  fetchActiveVoiceRoomsApi,
  joinVideoRoomApi,
  joinVoiceRoomApi,
  leaveVideoRoomApi,
  leaveVoiceRoomApi,
  startVideoRoomApi,
  startVoiceRoomApi,
  type LiveVoiceRoom,
} from '@/lib/circleSpacesApi';
import { ensureSession, refreshAccessTokenIfStale, setMemoryAccessToken } from '@/lib/circleSession';
import {
  createDirectRealtimeVoiceRoom,
  hasRealtimeVoiceWorkerUrl,
  joinOrCreateCircleRealtimeSession,
  joinRealtimeVoiceRoom,
  leaveRealtimeVoiceRoom,
  prefetchRealtimeVoiceWorkerUrl,
} from '@/lib/realtimeVoiceApi';
import { ringDmVoiceInvite } from '@/lib/dmVoiceApi';
import { mapVoiceError } from '@/lib/voiceErrorMap';
import {
  joinVoiceSignalingRoom,
  leaveVoiceSignalingRoom,
  voiceSignalingRoomIdForCall,
} from '@/lib/voiceRoomSignaling';
import { useNavigationStore } from '@/hooks/useNavigationStore';

import type { CircleActiveLiveCall } from '../types/circleLiveRoom';

const MAX_ROOM_PARTICIPANTS = 50;
const MAX_VIDEO_ROOM_PARTICIPANTS = 12;

const VOICE_WORKER_SETUP_HINT =
  'Voice calling is not configured yet. Your host can expose the Worker URL via the Circle API (`GET /api/public/client-features`), or add EXPO_PUBLIC_REALTIME_VOICE_WORKER_URL to client/.env for local builds.';

export function useCircleLiveRoom() {
  const { session } = useAuthStore();
  const { lang, t } = useAppUiLocale();
  const isZh = lang === 'zh';
  const nav = useNavigationStore();
  const lastDmDirectSeq = useRef(0);
  const lastCalleeSeq = useRef(0);

  const [activeCall, setActiveCall] = useState<CircleActiveLiveCall | null>(null);
  const [startBusy, setStartBusy] = useState(false);
  const [busyRoomId, setBusyRoomId] = useState<string | null>(null);
  const [voiceWorkerReady, setVoiceWorkerReady] = useState(() => hasRealtimeVoiceWorkerUrl());
  const [lastError, setLastError] = useState<string | null>(null);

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

  const applyVoiceError = useCallback(
    (e: unknown) => {
      const mapped = mapVoiceError(e, t);
      setLastError(mapped.message);
      Alert.alert(isZh ? '语音' : 'Voice', mapped.message);
    },
    [isZh, t]
  );

  const leaveEntireCall = useCallback(async (call: CircleActiveLiveCall) => {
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
      console.warn('[circle live room] leave', e);
    } finally {
      setActiveCall((curr) => (curr?.meetingId === call.meetingId ? null : curr));
    }
  }, []);

  const joinAndEnterCall = useCallback(
    async (room: LiveVoiceRoom) => {
      setBusyRoomId(room.roomId);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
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
          console.warn('[circle live room] signaling join', e);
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
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setBusyRoomId(null);
      }
    },
    [applyVoiceError, voiceWorkerReady]
  );

  const beginVoiceRoom = useCallback(
    async (circleId: string, callTitle?: string) => {
      setStartBusy(true);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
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
          console.warn('[circle live room] signaling after start', e);
        }
        const live = await joinOrCreateCircleRealtimeSession({
          title: (callTitle || created.title || 'Voice room').trim(),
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
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, applyVoiceError, isZh, voiceWorkerReady]
  );

  const beginVideoRoom = useCallback(
    async (circleId: string, callTitle?: string) => {
      setStartBusy(true);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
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
          console.warn('[circle live room] signaling after start', e);
        }
        const live = await joinOrCreateCircleRealtimeSession({
          title: (callTitle || created.title || 'Video room').trim(),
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
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, applyVoiceError, isZh, voiceWorkerReady]
  );

  const joinCircleLiveRoom = useCallback(
    async (circleId: string, kind: 'voice' | 'video' = 'voice') => {
      setStartBusy(true);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const list =
          kind === 'video'
            ? await fetchActiveVideoRoomsApi(s.userId, { limit: 40 }).catch(() => [] as LiveVoiceRoom[])
            : await fetchActiveVoiceRoomsApi(s.userId, { limit: 40 });
        const room = list.find((r) => r.circleId === circleId && (kind === 'video' ? r.kind === 'video' : r.kind !== 'video'));
        if (!room) {
          throw new Error(
            isZh ? '该圈子暂无进行中的房间。' : 'No active live room for this circle yet.'
          );
        }
        await joinAndEnterCall(room);
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, applyVoiceError, isZh, joinAndEnterCall, voiceWorkerReady]
  );

  const fetchLiveRoomsForCircle = useCallback(async (circleId: string) => {
    await refreshAccessTokenIfStale();
    const s = await ensureSession();
    const [voiceList, videoList] = await Promise.all([
      fetchActiveVoiceRoomsApi(s.userId, { limit: 40 }),
      fetchActiveVideoRoomsApi(s.userId, { limit: 40 }).catch(() => [] as LiveVoiceRoom[]),
    ]);
    const cid = String(circleId || '').trim();
    return [...voiceList, ...videoList].filter((r) => r.circleId === cid);
  }, []);

  const enterVoiceRoomById = useCallback(
    async (roomId: string, opts: { circleId: string; title?: string; kind?: 'voice' | 'video' }) => {
      setStartBusy(true);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const kind = opts.kind ?? 'voice';
        if (kind === 'video') {
          await joinVideoRoomApi(s.userId, roomId);
        } else {
          await joinVoiceRoomApi(s.userId, roomId);
        }
        try {
          await joinVoiceSignalingRoom(s.userId, roomId, s.accessToken ?? null);
        } catch (e) {
          console.warn('[circle live room] signaling join', e);
        }
        const live = await joinOrCreateCircleRealtimeSession({
          title: (opts.title || 'Voice room').trim(),
          circleId: opts.circleId,
          kind,
        });
        setActiveCall({
          roomId,
          meetingId: live.meetingId,
          authToken: live.authToken,
          circleId: opts.circleId,
          hostUserId: s.userId,
          callKind: kind,
        });
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, applyVoiceError, isZh, voiceWorkerReady]
  );

  const beginDmDirectCall = useCallback(
    async (peerUserId: string, peerName: string) => {
      setStartBusy(true);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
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
          callKind: 'voice',
        });
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, applyVoiceError, isZh, voiceWorkerReady]
  );

  const joinDmMeetingAsCallee = useCallback(
    async (meetingId: string) => {
      setStartBusy(true);
      setLastError(null);
      try {
        if (!voiceWorkerReady) throw new Error(VOICE_WORKER_SETUP_HINT);
        if (activeCall) {
          throw new Error(isZh ? '你已经在通话中，请先退出。' : 'You are already in a call. Leave it first.');
        }
        await refreshAccessTokenIfStale();
        const s = await ensureSession();
        setMemoryAccessToken(s.accessToken ?? null);
        const live = await joinRealtimeVoiceRoom(meetingId);
        setActiveCall({ roomId: '', meetingId: live.meetingId, authToken: live.authToken, hostUserId: null });
      } catch (e) {
        applyVoiceError(e);
      } finally {
        setStartBusy(false);
      }
    },
    [activeCall, applyVoiceError, isZh, voiceWorkerReady]
  );

  useEffect(() => {
    if (nav.dmDirectCallSeq === 0) return;
    if (nav.dmDirectCallSeq <= lastDmDirectSeq.current) return;
    if (activeCall || startBusy) return;
    lastDmDirectSeq.current = nav.dmDirectCallSeq;
    void beginDmDirectCall(nav.dmDirectCallPeerUserId, nav.dmDirectCallPeerName || (isZh ? 'Circle 成员' : 'Circle member'));
  }, [
    nav.dmDirectCallSeq,
    nav.dmDirectCallPeerUserId,
    nav.dmDirectCallPeerName,
    activeCall,
    startBusy,
    beginDmDirectCall,
    isZh,
  ]);

  useEffect(() => {
    if (!nav.dmCalleeJoinMeetingId || nav.dmCalleeJoinSeq === 0) return;
    if (nav.dmCalleeJoinSeq <= lastCalleeSeq.current) return;
    if (activeCall || startBusy) return;
    lastCalleeSeq.current = nav.dmCalleeJoinSeq;
    void joinDmMeetingAsCallee(nav.dmCalleeJoinMeetingId);
  }, [
    nav.dmCalleeJoinSeq,
    nav.dmCalleeJoinMeetingId,
    activeCall,
    startBusy,
    joinDmMeetingAsCallee,
  ]);

  return {
    activeCall,
    startBusy,
    busyRoomId,
    voiceWorkerReady,
    lastError,
    sessionUserId: session?.userId ?? null,
    selfProfileImageUrl: resolveAbsoluteCircleMediaUrl(session?.avatarUrl ?? null),
    isZh,
    beginVoiceRoom,
    beginVideoRoom,
    joinCircleLiveRoom,
    joinAndEnterCall,
    fetchLiveRoomsForCircle,
    enterVoiceRoomById,
    leaveEntireCall,
    beginDmDirectCall,
    joinDmMeetingAsCallee,
    voiceSignalingRoomIdForCall,
  };
}
