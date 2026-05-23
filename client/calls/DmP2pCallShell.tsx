import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Phone, PhoneOff, Video, VideoOff, Mic, MicOff, Volume2, VolumeX, SwitchCamera } from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Audio } from 'expo-av';

import {
  acceptDmP2pCallApi,
  cancelDmP2pCallApi,
  declineDmP2pCallApi,
  endDmP2pCallApi,
  fetchWebRtcIceServers,
  startDmP2pCallApi,
} from '../lib/dmP2pCallApi';
import { ensureSession, setMemoryAccessToken } from '../lib/circleSession';
import {
  joinVoiceSignalingRoom,
  leaveVoiceSignalingRoom,
  sendVoiceSignal,
  subscribeVoicePresence,
  subscribeVoiceSignal,
  type VoiceSignalPayload,
} from '../lib/voiceRoomSignaling';
import { loadLocalCallPrefs } from '../lib/circleCallsPrefs';
import { useDmVoiceSocket } from '../hooks/useDmVoiceSocket';
import { loadWebRtcModule } from './webrtcRuntime';
import { useDmP2pCallStore, type DmP2pKind } from './dmP2pCallStore';

type OverlayState =
  | { mode: 'hidden' }
  | {
      mode: 'starting';
      kind: DmP2pKind;
      peerName: string;
    }
  | {
      mode: 'outgoing';
      callId: string;
      roomId: string;
      chatId: string;
      kind: DmP2pKind;
      peerName: string;
      userId: string;
      token: string | null;
    }
  | {
      mode: 'connecting';
      callId: string;
      roomId: string;
      chatId: string;
      kind: DmP2pKind;
      peerName: string;
      userId: string;
      token: string | null;
    }
  | {
      mode: 'active';
      callId: string;
      roomId: string;
      chatId: string;
      kind: DmP2pKind;
      peerName: string;
      userId: string;
      token: string | null;
      role: 'caller' | 'callee';
      connectedAt: number;
    };

function applyLowDataVideoEncoding(pc: RTCPeerConnection, lowData: boolean) {
  if (!lowData) return;
  try {
    pc.getSenders().forEach((s) => {
      if (s.track?.kind !== 'video') return;
      const p = s.getParameters();
      const enc = p.encodings?.length ? [...p.encodings] : [{}];
      enc.forEach((e) => {
        e.maxBitrate = 250_000;
        e.scaleResolutionDownBy = Math.max(2, Number(e.scaleResolutionDownBy) || 2);
      });
      void s.setParameters({ ...p, encodings: enc }).catch(() => {});
    });
  } catch {
    /* */
  }
}

function formatStartCallError(status: number | undefined, message: string) {
  if (status === 409 && message.includes('busy_self')) return 'You already have a call in progress.';
  if (status === 409 && message.includes('busy_peer')) return 'The other person is on another call.';
  if (status === 409) return 'Call conflict. Try again in a moment.';
  if (status === 403) {
    if (message.includes('callee_incoming_disabled')) return 'They are not accepting calls right now.';
    if (message.includes('callee_circles_only')) return 'They only accept calls from people in their Circle.';
  }
  return message;
}

function formatClock(ms: number) {
  const sec = Math.max(0, Math.floor(ms / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${String(s).padStart(2, '0')}`;
}

function showCallError(title: string, message: string) {
  if (Platform.OS === 'web' && typeof window !== 'undefined' && typeof window.alert === 'function') {
    window.alert(`${title}\n\n${message}`);
    return;
  }
  Alert.alert(title, message);
}

function initials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (!parts.length) return 'C';
  return parts
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');
}

function mediaStreamToUrl(stream: MediaStream | null): string | null {
  if (!stream) return null;
  const fn = (stream as unknown as { toURL?: () => string }).toURL;
  return typeof fn === 'function' ? fn.call(stream) : null;
}

function WebRtcVideo({ stream, muted }: { stream: MediaStream | null; muted?: boolean }) {
  const ref = React.useRef<HTMLVideoElement | null>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.srcObject = stream;
    if (stream) void el.play().catch(() => {});
    return () => {
      el.srcObject = null;
    };
  }, [stream]);
  if (Platform.OS !== 'web') return null;
  return (
    <video
      ref={ref as unknown as React.RefObject<HTMLVideoElement>}
      playsInline
      autoPlay
      muted={Boolean(muted)}
      style={{ width: '100%', height: '100%', objectFit: 'cover', backgroundColor: '#000' }}
    />
  );
}

export function DmP2pCallShell() {
  useDmVoiceSocket();
  const outgoingRequest = useDmP2pCallStore((s) => s.outgoingRequest);
  const incomingInvite = useDmP2pCallStore((s) => s.incomingInvite);
  const callEvent = useDmP2pCallStore((s) => s.callEvent);
  const setIncomingInvite = useDmP2pCallStore((s) => s.setIncomingInvite);
  const consumeCallEvent = useDmP2pCallStore((s) => s.consumeCallEvent);

  const [overlay, setOverlay] = useState<OverlayState>({ mode: 'hidden' });
  const overlayRef = useRef<OverlayState>({ mode: 'hidden' });
  overlayRef.current = overlay;

  const [muted, setMuted] = useState(false);
  const [camOff, setCamOff] = useState(false);
  const [speakerOn, setSpeakerOn] = useState(true);
  const [reconnecting, setReconnecting] = useState(false);
  const [tick, setTick] = useState(0);

  const pcRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteSocketIdRef = useRef<string | null>(null);
  const pendingRemoteIceRef = useRef<unknown[]>([]);
  const pendingOfferRef = useRef<unknown | null>(null);
  const callerOfferRetryRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const ringTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const startupTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const reconnectAttemptRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const acceptedRef = useRef(false);
  const unsubRef = useRef<Array<() => void>>([]);
  const activeCallIdRef = useRef<string | null>(null);
  const mediaStartedAtRef = useRef<number | null>(null);
  const roleRef = useRef<'caller' | 'callee' | null>(null);
  const wakeLockRef = useRef<{ release?: () => Promise<void> } | null>(null);
  const [, forceMedia] = useState(0);
  const bumpMedia = useCallback(() => forceMedia((x) => x + 1), []);

  const applyAudioRoute = useCallback(async (useSpeaker: boolean) => {
    try {
      await Audio.setAudioModeAsync({
        allowsRecordingIOS: true,
        playsInSilentModeIOS: true,
        staysActiveInBackground: true,
        shouldDuckAndroid: false,
        playThroughEarpieceAndroid: !useSpeaker,
      });
    } catch {
      /* no-op */
    }
  }, []);

  const releaseWakeLock = useCallback(async () => {
    try {
      await wakeLockRef.current?.release?.();
    } catch {
      /* no-op */
    }
    wakeLockRef.current = null;
  }, []);

  const acquireWakeLock = useCallback(async () => {
    if (Platform.OS !== 'web') return;
    try {
      const nav = navigator as Navigator & {
        wakeLock?: { request: (type: 'screen') => Promise<{ release?: () => Promise<void> }> };
      };
      if (!nav.wakeLock?.request) return;
      wakeLockRef.current = await nav.wakeLock.request('screen');
    } catch {
      /* no-op */
    }
  }, []);

  const teardownRtc = useCallback(async (roomId: string | null, userId: string | null, token: string | null) => {
    if (ringTimeoutRef.current) {
      clearTimeout(ringTimeoutRef.current);
      ringTimeoutRef.current = null;
    }
    if (startupTimeoutRef.current) {
      clearTimeout(startupTimeoutRef.current);
      startupTimeoutRef.current = null;
    }
    if (reconnectAttemptRef.current) {
      clearTimeout(reconnectAttemptRef.current);
      reconnectAttemptRef.current = null;
    }
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current);
      reconnectTimeoutRef.current = null;
    }
    if (callerOfferRetryRef.current) {
      clearInterval(callerOfferRetryRef.current);
      callerOfferRetryRef.current = null;
    }
    unsubRef.current.forEach((u) => u());
    unsubRef.current = [];
    pendingRemoteIceRef.current = [];
    pendingOfferRef.current = null;
    acceptedRef.current = false;
    remoteSocketIdRef.current = null;
    roleRef.current = null;
    setReconnecting(false);
    try {
      pcRef.current?.close();
    } catch {
      /* */
    }
    pcRef.current = null;
    try {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      /* */
    }
    localStreamRef.current = null;
    remoteStreamRef.current = null;
    await releaseWakeLock();
    if (roomId && userId) {
      try {
        await leaveVoiceSignalingRoom(userId, roomId);
      } catch {
        /* */
      }
    }
    void applyAudioRoute(true).catch(() => {});
    bumpMedia();
  }, [applyAudioRoute, bumpMedia, releaseWakeLock]);

  const flushIce = useCallback(async (pc: RTCPeerConnection, RTCIceCandidate: typeof globalThis.RTCIceCandidate) => {
    for (const chunk of pendingRemoteIceRef.current) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(chunk as RTCIceCandidateInit));
      } catch {
        /* */
      }
    }
    pendingRemoteIceRef.current = [];
  }, []);

  const p2pFailoverRef = useRef<(() => void | Promise<void>) | null>(null);
  const iceFailStreakRef = useRef(0);

  const scheduleReconnectFail = useCallback(() => {
    if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
    reconnectTimeoutRef.current = setTimeout(() => {
      const o = overlayRef.current;
      if (o.mode !== 'active') return;
      void (async () => {
        await teardownRtc(o.roomId, o.userId, o.token);
        setOverlay({ mode: 'hidden' });
        const failover = p2pFailoverRef.current;
        p2pFailoverRef.current = null;
        if (failover) {
          await failover();
          return;
        }
        Alert.alert('Call ended', 'Call ended due to network issue.');
      })();
    }, 15_000);
  }, [teardownRtc]);

  /** Caller pipeline */
  useEffect(() => {
    const req = useDmP2pCallStore.getState().outgoingRequest;
    if (!req) return;
    useDmP2pCallStore.setState({ outgoingRequest: null });
    p2pFailoverRef.current = req.onP2pFailed ?? null;
    iceFailStreakRef.current = 0;

    let cancelled = false;
    void (async () => {
      try {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
        setOverlay({
          mode: 'starting',
          kind: req.kind,
          peerName: req.peerDisplayName,
        });
        if (startupTimeoutRef.current) clearTimeout(startupTimeoutRef.current);
        startupTimeoutRef.current = setTimeout(() => {
          const o = overlayRef.current;
          if (o.mode !== 'starting') return;
          setOverlay({ mode: 'hidden' });
          showCallError('Call failed', 'Start call timed out. Server unreachable or slow.');
        }, 15_000);
        const callPrefs = await loadLocalCallPrefs(req.userId);
        setSpeakerOn(callPrefs.autoSpeaker !== false);
        const { callId, signalingRoomId } = await startDmP2pCallApi(req.userId, {
          chatId: req.chatId,
          kind: req.kind,
          callerDisplayName: req.peerDisplayName,
        });
        if (cancelled) return;
        activeCallIdRef.current = callId;
        setOverlay({
          mode: 'outgoing',
          callId,
          roomId: signalingRoomId,
          chatId: req.chatId,
          kind: req.kind,
          peerName: req.peerDisplayName,
          userId: req.userId,
          token: req.accessToken,
        });
        if (startupTimeoutRef.current) {
          clearTimeout(startupTimeoutRef.current);
          startupTimeoutRef.current = null;
        }
        const joinedParticipants = await joinVoiceSignalingRoom(req.userId, signalingRoomId, req.accessToken);
        if (cancelled) return;

        const iceServers = await fetchWebRtcIceServers(req.userId);
        const rtc = await loadWebRtcModule();
        const videoConstraints: boolean | MediaTrackConstraints =
          req.kind === 'video'
            ? callPrefs.lowData
              ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { max: 20 } }
              : { facingMode: 'user' }
            : false;
        const stream = await rtc.mediaDevices.getUserMedia({
          audio: true,
          video: videoConstraints,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        localStreamRef.current = stream;
        bumpMedia();
        if (req.kind === 'video' && !callPrefs.cameraDefaultOn) {
          stream.getVideoTracks().forEach((t) => {
            t.enabled = false;
          });
          setCamOff(true);
        }

        const pc = new rtc.RTCPeerConnection({ iceServers });
        pcRef.current = pc;
        roleRef.current = 'caller';
        stream.getTracks().forEach((t) => pc.addTrack(t, stream));

        pc.onicecandidate = (ev: RTCPeerConnectionIceEvent) => {
          const to = remoteSocketIdRef.current;
          if (!ev.candidate || !to) return;
          void sendVoiceSignal(
            req.userId,
            signalingRoomId,
            to,
            'ice-candidate',
            ev.candidate.toJSON(),
            req.accessToken
          ).catch(() => {});
        };
        pc.ontrack = (ev: RTCTrackEvent) => {
          const rs = ev.streams[0];
          if (!rs) return;
          remoteStreamRef.current = rs;
          bumpMedia();
          if (!mediaStartedAtRef.current) {
            mediaStartedAtRef.current = Date.now();
            if (reconnectTimeoutRef.current) {
              clearTimeout(reconnectTimeoutRef.current);
              reconnectTimeoutRef.current = null;
            }
            setReconnecting(false);
            void acquireWakeLock();
            void applyAudioRoute(speakerOn);
            setOverlay({
              mode: 'active',
              callId,
              roomId: signalingRoomId,
              chatId: req.chatId,
              kind: req.kind,
              peerName: req.peerDisplayName,
              userId: req.userId,
              token: req.accessToken,
              role: 'caller',
              connectedAt: Date.now(),
            });
          }
        };

        pc.onconnectionstatechange = () => {
          const st = pc.connectionState;
          if (st === 'connected') {
            if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
            setReconnecting(false);
            return;
          }
          if (st === 'disconnected' || st === 'failed') {
            setReconnecting(true);
            if (st === 'failed') {
              iceFailStreakRef.current += 1;
              if (iceFailStreakRef.current >= 2 && p2pFailoverRef.current) {
                const failover = p2pFailoverRef.current;
                p2pFailoverRef.current = null;
                void (async () => {
                  await teardownRtc(signalingRoomId, req.userId, req.accessToken);
                  setOverlay({ mode: 'hidden' });
                  await failover();
                })();
                return;
              }
            }
            scheduleReconnectFail();
            if (reconnectAttemptRef.current) clearTimeout(reconnectAttemptRef.current);
            reconnectAttemptRef.current = setTimeout(async () => {
              try {
                if (typeof pc.restartIce === 'function') pc.restartIce();
                const to = remoteSocketIdRef.current;
                if (to && roleRef.current === 'caller') {
                  const offer = await pc.createOffer({ iceRestart: true });
                  await pc.setLocalDescription(offer);
                  await sendVoiceSignal(req.userId, signalingRoomId, to, 'offer', offer, req.accessToken);
                }
              } catch {
                /* no-op */
              }
            }, 800);
          }
        };

        const unsubSig = subscribeVoiceSignal(
          req.userId,
          async (sig) => {
            if (sig.roomId !== signalingRoomId || sig.fromUserId === req.userId) return;
            if (sig.signalType === 'answer') {
              try {
                if (pc.signalingState === 'stable' && pc.remoteDescription) return;
                await pc.setRemoteDescription(new rtc.RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
                await flushIce(pc, rtc.RTCIceCandidate);
              } catch {
                /* */
              }
            } else if (sig.signalType === 'offer') {
              try {
                remoteSocketIdRef.current = sig.fromSocketId;
                await pc.setRemoteDescription(new rtc.RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                await sendVoiceSignal(req.userId, signalingRoomId, sig.fromSocketId, 'answer', answer, req.accessToken);
              } catch {
                /* no-op */
              }
            } else if (sig.signalType === 'ice-candidate') {
              try {
                if (!pc.remoteDescription) pendingRemoteIceRef.current.push(sig.payload);
                else await pc.addIceCandidate(new rtc.RTCIceCandidate(sig.payload as RTCIceCandidateInit));
              } catch {
                /* */
              }
            }
          },
          req.accessToken
        );
        unsubRef.current.push(unsubSig);

        const tryOffer = async () => {
          if (cancelled) return;
          const remote = remoteSocketIdRef.current;
          if (!remote || pc.signalingState !== 'stable' || pc.remoteDescription) return;
          try {
            const offer = await pc.createOffer();
            await pc.setLocalDescription(offer);
            applyLowDataVideoEncoding(pc, callPrefs.lowData);
            await sendVoiceSignal(req.userId, signalingRoomId, remote, 'offer', offer, req.accessToken);
          } catch (e) {
            console.warn('[dm_p2p] offer', e);
          }
        };

        const unsubPr = subscribeVoicePresence(
          req.userId,
          (p) => {
            if (p.roomId !== signalingRoomId) return;
            const other = p.participants.find((x) => x.userId !== req.userId);
            if (other?.socketId) {
              remoteSocketIdRef.current = other.socketId;
              acceptedRef.current = true;
              void tryOffer();
            }
          },
          req.accessToken
        );
        unsubRef.current.push(unsubPr);

        // Race fix: if callee already joined before presence listener attached, use join ack participants.
        const existingOther = joinedParticipants.find((x) => x.userId !== req.userId);
        if (existingOther?.socketId) {
          remoteSocketIdRef.current = existingOther.socketId;
          acceptedRef.current = true;
          void tryOffer();
        }

        if (callerOfferRetryRef.current) clearInterval(callerOfferRetryRef.current);
        callerOfferRetryRef.current = setInterval(() => {
          if (cancelled) return;
          if (pc.remoteDescription) {
            if (callerOfferRetryRef.current) clearInterval(callerOfferRetryRef.current);
            callerOfferRetryRef.current = null;
            return;
          }
          if (remoteSocketIdRef.current) void tryOffer();
        }, 5000);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        const st = (e as { status?: number }).status;
        if (!cancelled) {
          if (startupTimeoutRef.current) {
            clearTimeout(startupTimeoutRef.current);
            startupTimeoutRef.current = null;
          }
          if (req.onP2pFailed) {
            await teardownRtc(null, null, null);
            setOverlay({ mode: 'hidden' });
            await req.onP2pFailed();
            return;
          }
          showCallError('Call failed', formatStartCallError(st, msg));
          setOverlay({ mode: 'hidden' });
          await teardownRtc(null, null, null);
        }
      }
    })();

    return () => {
      cancelled = true;
      p2pFailoverRef.current = null;
      if (startupTimeoutRef.current) {
        clearTimeout(startupTimeoutRef.current);
        startupTimeoutRef.current = null;
      }
      if (callerOfferRetryRef.current) {
        clearInterval(callerOfferRetryRef.current);
        callerOfferRetryRef.current = null;
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- only re-run when a new outgoing request is queued
  }, [outgoingRequest]);

  useEffect(() => {
    if (!callEvent) return;
    const ev = callEvent;
    consumeCallEvent();
    const o = overlayRef.current;

    if (ev.type === 'accepted' && activeCallIdRef.current === ev.callId) {
      acceptedRef.current = true;
    }

    if (ev.type === 'declined' || ev.type === 'cancelled' || ev.type === 'timeout') {
      if (o.mode !== 'hidden' && 'callId' in o && o.callId === ev.callId) {
        void (async () => {
          await teardownRtc(o.roomId, o.userId, o.token);
          setOverlay({ mode: 'hidden' });
          if (ev.type === 'declined') Alert.alert('Call', 'Call declined.');
          if (ev.type === 'timeout') Alert.alert('Call', 'No answer.');
        })();
      }
    }
    if (ev.type === 'remote_ended') {
      if (o.mode === 'active' && o.callId === ev.callId) {
        void (async () => {
          await teardownRtc(o.roomId, o.userId, o.token);
          setOverlay({ mode: 'hidden' });
        })();
      }
    }
  }, [callEvent, consumeCallEvent, teardownRtc]);

  useEffect(() => {
    if (overlay.mode !== 'active') return;
    const t = setInterval(() => setTick((x) => x + 1), 1000);
    return () => clearInterval(t);
  }, [overlay.mode]);

  const onCancelOutgoing = useCallback(async () => {
    const o = overlayRef.current;
    if (o.mode !== 'outgoing') return;
    try {
      await cancelDmP2pCallApi(o.userId, o.callId);
    } catch {
      /* */
    }
    await teardownRtc(o.roomId, o.userId, o.token);
    activeCallIdRef.current = null;
    setOverlay({ mode: 'hidden' });
  }, [teardownRtc]);

  const onDeclineIncoming = useCallback(async () => {
    const inv = incomingInvite;
    if (!inv) return;
    setIncomingInvite(null);
    try {
      const s = await ensureSession();
      await declineDmP2pCallApi(s.userId, inv.callId);
    } catch {
      /* */
    }
  }, [incomingInvite, setIncomingInvite]);

  const onAcceptIncoming = useCallback(async () => {
    const inv = incomingInvite;
    if (!inv) return;
    setIncomingInvite(null);
    const s = await ensureSession();
    setMemoryAccessToken(s.accessToken ?? null);
    const userId = s.userId;
    const token = s.accessToken ?? null;

    setOverlay({
      mode: 'connecting',
      callId: inv.callId,
      roomId: inv.signalingRoomId,
      chatId: inv.chatId,
      kind: inv.kind,
      peerName: inv.callerDisplayName,
      userId,
      token,
    });

    try {
      const { signalingRoomId } = await acceptDmP2pCallApi(userId, inv.callId);
      activeCallIdRef.current = inv.callId;
      const joinedParticipants = await joinVoiceSignalingRoom(userId, signalingRoomId, token);

      const pendingVoiceSigs: VoiceSignalPayload[] = [];
      let dispatchVoiceSig: ((sig: VoiceSignalPayload) => Promise<void>) | null = null;

      const unsubSigBuffered = subscribeVoiceSignal(
        userId,
        async (sig) => {
          if (sig.roomId !== signalingRoomId || sig.fromUserId === userId) return;
          if (!dispatchVoiceSig) {
            pendingVoiceSigs.push(sig);
            return;
          }
          await dispatchVoiceSig(sig);
        },
        token
      );
      unsubRef.current.push(unsubSigBuffered);

      const callPrefs = await loadLocalCallPrefs(userId);
      setSpeakerOn(callPrefs.autoSpeaker !== false);
      const iceServers = await fetchWebRtcIceServers(userId);
      const rtc = await loadWebRtcModule();
      const videoConstraints: boolean | MediaTrackConstraints =
        inv.kind === 'video'
          ? callPrefs.lowData
            ? { facingMode: 'user', width: { ideal: 480 }, height: { ideal: 640 }, frameRate: { max: 20 } }
            : { facingMode: 'user' }
          : false;
      const stream = await rtc.mediaDevices.getUserMedia({
        audio: true,
        video: videoConstraints,
      });
      localStreamRef.current = stream;
      bumpMedia();
      if (inv.kind === 'video' && !callPrefs.cameraDefaultOn) {
        stream.getVideoTracks().forEach((t) => {
          t.enabled = false;
        });
        setCamOff(true);
      }

      const pc = new rtc.RTCPeerConnection({ iceServers });
      pcRef.current = pc;
      roleRef.current = 'callee';
      stream.getTracks().forEach((t) => pc.addTrack(t, stream));

      let callerSocketId: string | null = null;

      pc.onicecandidate = (ev: RTCPeerConnectionIceEvent) => {
        if (!ev.candidate || !callerSocketId) return;
        void sendVoiceSignal(userId, signalingRoomId, callerSocketId, 'ice-candidate', ev.candidate.toJSON(), token).catch(
          () => {}
        );
      };
      pc.ontrack = (ev: RTCTrackEvent) => {
        const rs = ev.streams[0];
        if (!rs) return;
        remoteStreamRef.current = rs;
        bumpMedia();
        if (!mediaStartedAtRef.current) {
          mediaStartedAtRef.current = Date.now();
          if (reconnectTimeoutRef.current) {
            clearTimeout(reconnectTimeoutRef.current);
            reconnectTimeoutRef.current = null;
          }
          setReconnecting(false);
          void acquireWakeLock();
          void applyAudioRoute(speakerOn);
          setOverlay({
            mode: 'active',
            callId: inv.callId,
            roomId: signalingRoomId,
            chatId: inv.chatId,
            kind: inv.kind,
            peerName: inv.callerDisplayName,
            userId,
            token,
            role: 'callee',
            connectedAt: Date.now(),
          });
        }
      };

      pc.onconnectionstatechange = () => {
        const st = pc.connectionState;
        if (st === 'connected') {
          if (reconnectTimeoutRef.current) clearTimeout(reconnectTimeoutRef.current);
          setReconnecting(false);
          return;
        }
        if (st === 'disconnected' || st === 'failed') {
          setReconnecting(true);
          scheduleReconnectFail();
          if (reconnectAttemptRef.current) clearTimeout(reconnectAttemptRef.current);
          reconnectAttemptRef.current = setTimeout(async () => {
            try {
              if (typeof pc.restartIce === 'function') pc.restartIce();
              if (callerSocketId && roleRef.current === 'callee') {
                const offer = await pc.createOffer({ iceRestart: true });
                await pc.setLocalDescription(offer);
                await sendVoiceSignal(userId, signalingRoomId, callerSocketId, 'offer', offer, token);
              }
            } catch {
              /* no-op */
            }
          }, 800);
        }
      };

      const applyOffer = async (payload: unknown, answerTo: string) => {
        callerSocketId = answerTo;
        if (pc.signalingState === 'have-local-offer') {
          await pc.setLocalDescription({ type: 'rollback' } as RTCSessionDescriptionInit);
        }
        await pc.setRemoteDescription(new rtc.RTCSessionDescription(payload as RTCSessionDescriptionInit));
        await flushIce(pc, rtc.RTCIceCandidate);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        applyLowDataVideoEncoding(pc, callPrefs.lowData);
        await sendVoiceSignal(userId, signalingRoomId, answerTo, 'answer', answer, token);
      };

      dispatchVoiceSig = async (sig) => {
        if (sig.roomId !== signalingRoomId || sig.fromUserId === userId) return;
        if (sig.signalType === 'offer') {
          await applyOffer(sig.payload, sig.fromSocketId);
        } else if (sig.signalType === 'answer') {
          try {
            await pc.setRemoteDescription(new rtc.RTCSessionDescription(sig.payload as RTCSessionDescriptionInit));
          } catch {
            /* no-op */
          }
        } else if (sig.signalType === 'ice-candidate') {
          try {
            if (!pc.remoteDescription) pendingRemoteIceRef.current.push(sig.payload);
            else await pc.addIceCandidate(new rtc.RTCIceCandidate(sig.payload as RTCIceCandidateInit));
          } catch {
            /* */
          }
        }
      };

      const early = pendingVoiceSigs.splice(0, pendingVoiceSigs.length);
      for (const s of early) {
        await dispatchVoiceSig(s);
      }

      const unsubPr = subscribeVoicePresence(
        userId,
        (p) => {
          if (p.roomId !== signalingRoomId) return;
          const other = p.participants.find((x) => x.userId !== userId);
          if (other?.socketId) remoteSocketIdRef.current = other.socketId;
        },
        token
      );
      unsubRef.current.push(unsubPr);

      // Race fix: if caller was already in room before listener bound, seed socket id from join ack.
      const existingCaller = joinedParticipants.find((x) => x.userId !== userId);
      if (existingCaller?.socketId) {
        remoteSocketIdRef.current = existingCaller.socketId;
        callerSocketId = existingCaller.socketId;
      }
    } catch (e) {
      showCallError('Call', e instanceof Error ? e.message : String(e));
      await teardownRtc(null, null, null);
      setOverlay({ mode: 'hidden' });
    }
  }, [
    acquireWakeLock,
    applyAudioRoute,
    bumpMedia,
    flushIce,
    incomingInvite,
    scheduleReconnectFail,
    setIncomingInvite,
    speakerOn,
    teardownRtc,
  ]);

  const onEndActive = useCallback(async () => {
    const o = overlayRef.current;
    if (o.mode !== 'active') return;
    const dur = mediaStartedAtRef.current ? Date.now() - mediaStartedAtRef.current : 0;
    try {
      await endDmP2pCallApi(o.userId, o.callId, dur);
    } catch {
      /* */
    }
    await teardownRtc(o.roomId, o.userId, o.token);
    mediaStartedAtRef.current = null;
    activeCallIdRef.current = null;
    setOverlay({ mode: 'hidden' });
  }, [teardownRtc]);

  const incomingVisible = Boolean(incomingInvite) && overlay.mode === 'hidden';

  const elapsedMs = useMemo(() => {
    if (overlay.mode !== 'active') return 0;
    return Math.max(0, Date.now() - overlay.connectedAt);
  }, [overlay, tick]);

  const remoteUrl = useMemo(() => mediaStreamToUrl(remoteStreamRef.current), [tick, overlay.mode]);
  const localUrl = useMemo(() => mediaStreamToUrl(localStreamRef.current), [tick, overlay.mode]);

  const NativeRTCView = useMemo(() => {
    if (Platform.OS === 'web') return null;
    try {
      return require('@cloudflare/react-native-webrtc').RTCView as React.ComponentType<{
        streamURL?: string;
        objectFit?: 'contain' | 'cover';
        mirror?: boolean;
        style?: object;
      }>;
    } catch {
      return null;
    }
  }, []);

  const callModalPresentation = Platform.OS === 'ios' ? ('fullScreen' as const) : undefined;

  return (
    <>
      <Modal
        visible={incomingVisible}
        transparent
        animationType="fade"
        presentationStyle={callModalPresentation}
      >
        <View style={styles.backdrop}>
          <View style={styles.card}>
            <Text style={styles.title}>Incoming {incomingInvite?.kind === 'video' ? 'video' : 'voice'} call</Text>
            <Text style={styles.sub}>{incomingInvite?.callerDisplayName}</Text>
            <View style={styles.row}>
              <Pressable style={[styles.btn, styles.btnMuted]} onPress={() => void onDeclineIncoming()}>
                <Text style={styles.btnText}>Decline</Text>
              </Pressable>
              <Pressable style={[styles.btn, styles.btnAccent]} onPress={() => void onAcceptIncoming()}>
                <Text style={styles.btnText}>Accept</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal
        visible={overlay.mode === 'outgoing'}
        animationType="fade"
        presentationStyle={callModalPresentation}
      >
        <View style={styles.ringingFull}>
          <View style={styles.ringingTop}>
            <Text style={styles.ringingName}>{overlay.mode === 'outgoing' ? overlay.peerName : ''}</Text>
            <Text style={styles.ringingState}>Ringing…</Text>
          </View>
          <View style={styles.ringingAvatarWrap}>
            <Text style={styles.ringingAvatarText}>
              {overlay.mode === 'outgoing' ? initials(overlay.peerName) : 'C'}
            </Text>
          </View>
          <View style={styles.ringingToolbar}>
            <Pressable style={[styles.toolBtn, styles.hangSolid]} onPress={() => void onCancelOutgoing()}>
              <PhoneOff color="#fff" size={24} />
            </Pressable>
          </View>
        </View>
      </Modal>

      <Modal
        visible={overlay.mode === 'connecting' || overlay.mode === 'starting'}
        transparent
        animationType="fade"
        presentationStyle={callModalPresentation}
      >
        <View style={styles.full}>
          <ActivityIndicator color="#a5b4fc" size="large" />
          <Text style={[styles.fullSub, { marginTop: 16 }]}>
            {overlay.mode === 'starting' ? 'Starting call…' : 'Connecting…'}
          </Text>
        </View>
      </Modal>

      <Modal
        visible={overlay.mode === 'active'}
        animationType="slide"
        presentationStyle={callModalPresentation}
      >
        <View style={styles.full}>
          <Text style={styles.timer}>{formatClock(elapsedMs)}</Text>
          {reconnecting ? <Text style={styles.reconnecting}>Reconnecting…</Text> : null}
          {overlay.mode === 'active' && overlay.kind === 'video' ? (
            <View style={styles.videoStage}>
              {Platform.OS === 'web' ? (
                <WebRtcVideo stream={remoteStreamRef.current} />
              ) : NativeRTCView && remoteUrl ? (
                <NativeRTCView streamURL={remoteUrl} objectFit="cover" style={StyleSheet.absoluteFillObject as object} />
              ) : (
                <View style={styles.videoFallback}>
                  <Text style={styles.fullSub}>Video</Text>
                </View>
              )}
              <View style={styles.pip}>
                {Platform.OS === 'web' ? (
                  <WebRtcVideo stream={localStreamRef.current} muted />
                ) : NativeRTCView && localUrl ? (
                  <NativeRTCView streamURL={localUrl} objectFit="cover" mirror style={{ flex: 1 }} />
                ) : null}
              </View>
            </View>
          ) : (
            <View style={styles.audioStage}>
              <Phone color="#e2e8f0" size={56} strokeWidth={2} />
              <Text style={styles.fullSub}>{overlay.mode === 'active' ? overlay.peerName : ''}</Text>
              {Platform.OS === 'web' ? <WebRtcVideo stream={remoteStreamRef.current} /> : null}
            </View>
          )}

          <View style={styles.toolbar}>
            <Pressable
              style={styles.toolBtn}
              onPress={() => {
                setMuted((m) => {
                  const next = !m;
                  localStreamRef.current?.getAudioTracks().forEach((t) => {
                    t.enabled = !next;
                  });
                  return next;
                });
              }}
            >
              {muted ? <MicOff color="#fff" size={22} /> : <Mic color="#fff" size={22} />}
            </Pressable>
            <Pressable
              style={styles.toolBtn}
              onPress={() => {
                setSpeakerOn((cur) => {
                  const next = !cur;
                  void applyAudioRoute(next);
                  return next;
                });
              }}
            >
              {speakerOn ? <Volume2 color="#fff" size={22} /> : <VolumeX color="#fff" size={22} />}
            </Pressable>
            {overlay.mode === 'active' && overlay.kind === 'video' ? (
              <>
                <Pressable
                  style={styles.toolBtn}
                  onPress={() => {
                    setCamOff((c) => {
                      const next = !c;
                      localStreamRef.current?.getVideoTracks().forEach((t) => {
                        t.enabled = !next;
                      });
                      return next;
                    });
                  }}
                >
                  {camOff ? <VideoOff color="#fff" size={22} /> : <Video color="#fff" size={22} />}
                </Pressable>
                <Pressable
                  style={styles.toolBtn}
                  onPress={() => {
                    try {
                      const vt = localStreamRef.current?.getVideoTracks?.()[0] as { _switchCamera?: () => void } | undefined;
                      vt?._switchCamera?.();
                    } catch {
                      /* no-op */
                    }
                  }}
                >
                  <SwitchCamera color="#fff" size={20} />
                </Pressable>
              </>
            ) : null}
            <Pressable style={[styles.toolBtn, styles.hangSolid]} onPress={() => void onEndActive()}>
              <PhoneOff color="#fff" size={24} />
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.55)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  card: {
    width: '100%',
    maxWidth: 360,
    borderRadius: 12,
    padding: 20,
    backgroundColor: '#0f172a',
    gap: 10,
  },
  title: { color: '#f8fafc', fontWeight: '800', fontSize: 18 },
  sub: { color: '#94a3b8', fontWeight: '600', fontSize: 15 },
  row: { flexDirection: 'row', gap: 10, marginTop: 8 },
  btn: { flex: 1, borderRadius: 10, minHeight: 46, alignItems: 'center', justifyContent: 'center' },
  btnMuted: { backgroundColor: '#475569' },
  btnAccent: { backgroundColor: '#22c55e' },
  btnText: { color: '#fff', fontWeight: '800' },
  full: {
    flex: 1,
    backgroundColor: '#020617',
    paddingTop: Platform.OS === 'web' ? 24 : 48,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  fullTitle: { color: '#f1f5f9', fontSize: 22, fontWeight: '800' },
  fullSub: { color: '#94a3b8', marginTop: 8, fontSize: 16 },
  ringingFull: {
    flex: 1,
    backgroundColor: '#020617',
    paddingTop: Platform.OS === 'web' ? 24 : 48,
    paddingHorizontal: 16,
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  ringingTop: {
    marginTop: 8,
    alignItems: 'center',
  },
  ringingName: { color: '#f8fafc', fontSize: 26, fontWeight: '800', textAlign: 'center' },
  ringingState: { color: '#94a3b8', marginTop: 6, fontSize: 18, fontWeight: '700' },
  ringingAvatarWrap: {
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(59,130,246,0.28)',
    borderWidth: 2,
    borderColor: 'rgba(148,163,184,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  ringingAvatarText: { color: '#e2e8f0', fontSize: 72, fontWeight: '800' },
  ringingToolbar: {
    width: '100%',
    paddingBottom: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hang: { alignItems: 'center', gap: 8 },
  hangText: { color: '#fecaca', fontWeight: '700' },
  timer: { color: '#e2e8f0', fontSize: 20, fontWeight: '800', marginBottom: 12 },
  reconnecting: { color: '#fbbf24', fontSize: 14, fontWeight: '700', marginBottom: 10 },
  videoStage: { flex: 1, width: '100%', backgroundColor: '#000', borderRadius: 12, overflow: 'hidden' },
  videoFallback: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  pip: {
    position: 'absolute',
    right: 12,
    bottom: 12,
    width: 112,
    height: 160,
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.25)',
    backgroundColor: '#111',
  },
  audioStage: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, width: '100%' },
  toolbar: {
    flexDirection: 'row',
    gap: 16,
    paddingVertical: 20,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolBtn: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: 'rgba(148,163,184,0.35)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  hangSolid: { backgroundColor: '#dc2626', width: 58, height: 58, borderRadius: 29 },
});
