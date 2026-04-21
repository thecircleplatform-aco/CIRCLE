import { useEffect } from 'react';
import { io, type Socket } from 'socket.io-client';
import { circleApiBaseUrl } from '../lib/circleApiEnv';
import { ensureSession, setMemoryAccessToken } from '../lib/circleSession';
import { setIncomingDmVoiceInvite, type IncomingDmVoiceInvite } from './useNavigationStore';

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
        if (!s.accessToken) return;

        const url = circleApiBaseUrl();
        socket = io(url, {
          transports: ['websocket', 'polling'],
          reconnection: true,
          reconnectionAttempts: Infinity,
          reconnectionDelay: 800,
          timeout: 20000,
        });

        const identify = () => {
          socket?.emit('identify_app', { accessToken: s.accessToken });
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
