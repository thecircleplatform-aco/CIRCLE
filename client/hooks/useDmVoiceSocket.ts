import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import {
  useDmP2pCallStore,
  type DmP2pInvitePayload,
  type DmP2pKind,
  type DmP2pSocketCallEvent,
} from '../calls/dmP2pCallStore';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import { ensureSession, setMemoryAccessToken } from '../lib/circleSession';
import { setIncomingDmVoiceInvite, type IncomingDmVoiceInvite } from './useNavigationStore';

function parseP2pInvite(raw: unknown): DmP2pInvitePayload | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const callId = typeof o.callId === 'string' ? o.callId.trim() : '';
  const chatId = typeof o.chatId === 'string' ? o.chatId.trim() : '';
  const signalingRoomId = typeof o.signalingRoomId === 'string' ? o.signalingRoomId.trim() : '';
  const callerUserId = typeof o.callerUserId === 'string' ? String(o.callerUserId) : '';
  const callerDisplayName =
    typeof o.callerDisplayName === 'string' ? String(o.callerDisplayName || 'Someone') : 'Someone';
  const kind: DmP2pKind = o.kind === 'video' ? 'video' : 'audio';
  if (!callId || !chatId || !signalingRoomId || callerUserId.length < 8) return null;
  return {
    callId,
    chatId,
    kind,
    callerUserId,
    callerDisplayName: callerDisplayName.slice(0, 80),
    signalingRoomId,
  };
}

function parseP2pEvent(raw: unknown): DmP2pSocketCallEvent | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const type = o.type;
  const callId = typeof o.callId === 'string' ? o.callId.trim() : '';
  if (!callId) return null;
  if (type === 'ringing') return { type: 'ringing', callId };
  if (type === 'accepted') {
    return {
      type: 'accepted',
      callId,
      signalingRoomId: typeof o.signalingRoomId === 'string' ? o.signalingRoomId.trim() : undefined,
    };
  }
  if (type === 'declined') return { type: 'declined', callId };
  if (type === 'cancelled') return { type: 'cancelled', callId };
  if (type === 'timeout') return { type: 'timeout', callId };
  if (type === 'remote_ended') return { type: 'remote_ended', callId };
  return null;
}

function isInvitePayload(raw: unknown): raw is IncomingDmVoiceInvite {
  if (!raw || typeof raw !== 'object') return false;
  const o = raw as Record<string, unknown>;
  return (
    typeof o.meetingId === 'string' &&
    o.meetingId.trim().length > 4 &&
    typeof o.callerUserId === 'string' &&
    typeof o.callerDisplayName === 'string'
  );
}

/** Subscribes to `dm_voice_invite` on the main Circle socket (identify_app). */
export function useDmVoiceSocket() {
  useEffect(() => {
    let socket: Socket | null = null;
    let cancelled = false;

    void (async () => {
      try {
        const s = await ensureSession();
        if (cancelled) return;
        setMemoryAccessToken(s.accessToken ?? null);

        const url = circleApiBaseUrl();
        socket = io(url, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 800,
          timeout: 20000,
        });

        const identify = () => {
          socket?.emit(
            'identify_app',
            {
              accessToken: s.accessToken ?? undefined,
              userId: s.userId,
            },
            (ack?: { ok?: boolean; error?: string }) => {
              if (!ack?.ok) {
                console.warn('[dm_voice_socket] identify_app failed', ack?.error || 'unknown');
                // Retry once with userId-only for expired/invalid token cases.
                socket?.emit(
                  'identify_app',
                  { userId: s.userId },
                  (retryAck?: { ok?: boolean; error?: string }) => {
                    if (!retryAck?.ok) {
                      console.warn('[dm_voice_socket] identify_app retry failed', retryAck?.error || 'unknown');
                    }
                  }
                );
              }
            }
          );
        };

        socket.on('connect', identify);
        socket.on('dm_voice_invite', (payload: unknown) => {
          if (!isInvitePayload(payload)) return;
          setIncomingDmVoiceInvite({
            meetingId: payload.meetingId.trim(),
            callerUserId: String(payload.callerUserId),
            callerDisplayName: String(payload.callerDisplayName || 'Someone').slice(0, 80),
          });
        });

        socket.on('dm_p2p_call_invite', (payload: unknown) => {
          const inv = parseP2pInvite(payload);
          if (inv) useDmP2pCallStore.getState().setIncomingInvite(inv);
        });
        socket.on('dm_p2p_call_event', (payload: unknown) => {
          const ev = parseP2pEvent(payload);
          if (ev) useDmP2pCallStore.getState().pushCallEvent(ev);
        });

        if (socket.connected) identify();
      } catch {
        /* */
      }
    })();

    return () => {
      cancelled = true;
      socket?.removeAllListeners();
      socket?.disconnect();
    };
  }, []);
}
