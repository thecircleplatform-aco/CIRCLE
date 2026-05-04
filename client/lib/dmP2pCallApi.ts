import { apiErrorOrHttpFallback } from './apiUserFacingError';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { readCircleApiJson } from './circleMessagesApi';
import { sessionHeaders } from './circleSession';

export type DmP2pCallKind = 'audio' | 'video';

export type IncomingCallPolicy = 'everyone' | 'circles_only' | 'nobody';

export type CircleCallPrefsApi = {
  incomingPolicy: IncomingCallPolicy;
  lowData: boolean;
  autoSpeaker: boolean;
  cameraDefaultOn: boolean;
  saveCallHistory: boolean;
  updatedAt: number;
};

export type IceServerDef = { urls: string | string[]; username?: string; credential?: string };

export async function fetchCallPrefsApi(userId: string): Promise<CircleCallPrefsApi> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/me/call-prefs`, { headers: sessionHeaders(userId) });
  const data = await readCircleApiJson<{ ok?: boolean; prefs?: CircleCallPrefsApi; error?: string }>(
    res,
    'call-prefs get'
  );
  if (!res.ok || !data.ok || !data.prefs) {
    throw new Error(apiErrorOrHttpFallback(data.error, `call-prefs get HTTP ${res.status}`));
  }
  return data.prefs;
}

export async function patchCallPrefsApi(
  userId: string,
  patch: Partial<{
    incomingPolicy: IncomingCallPolicy;
    lowData: boolean;
    autoSpeaker: boolean;
    cameraDefaultOn: boolean;
    saveCallHistory: boolean;
  }>
): Promise<CircleCallPrefsApi> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/me/call-prefs`, {
    method: 'PATCH',
    headers: { ...sessionHeaders(userId), 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  const data = await readCircleApiJson<{ ok?: boolean; prefs?: CircleCallPrefsApi; error?: string }>(
    res,
    'call-prefs patch'
  );
  if (!res.ok || !data.ok || !data.prefs) {
    throw new Error(apiErrorOrHttpFallback(data.error, `call-prefs patch HTTP ${res.status}`));
  }
  return data.prefs;
}

export async function fetchWebRtcIceServers(userId: string): Promise<IceServerDef[]> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/webrtc/ice`, { headers: sessionHeaders(userId) });
  const data = await readCircleApiJson<{ ok?: boolean; iceServers?: IceServerDef[]; error?: string }>(
    res,
    'webrtc ice'
  );
  if (!res.ok || !data.ok || !Array.isArray(data.iceServers)) {
    throw new Error(apiErrorOrHttpFallback(data.error, `webrtc ice HTTP ${res.status}`));
  }
  return data.iceServers;
}

export async function startDmP2pCallApi(
  userId: string,
  body: { chatId: string; kind: DmP2pCallKind; callerDisplayName?: string }
): Promise<{ callId: string; signalingRoomId: string; calleeUserId: string }> {
  const payload = JSON.stringify({
    chatId: body.chatId,
    kind: body.kind === 'video' ? 'video' : 'audio',
    callerDisplayName: body.callerDisplayName,
  });

  const startedAt = Date.now();
  const maxTotalMs = 15_000;
  const perAttemptMs = 5_000;

  const tryStart = async (api: string) => {
    const elapsed = Date.now() - startedAt;
    const remaining = Math.max(0, maxTotalMs - elapsed);
    if (remaining <= 0) {
      return {
        res: new Response(
          JSON.stringify({ ok: false, error: 'start_timeout' }),
          { status: 408, headers: { 'Content-Type': 'application/json' } }
        ),
        data: { ok: false, error: 'start_timeout' },
      };
    }
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), Math.min(perAttemptMs, remaining));
    let res: Response;
    try {
      res = await fetch(`${api}/api/dm-calls/start`, {
        method: 'POST',
        headers: sessionHeaders(userId),
        body: payload,
        signal: controller.signal,
      });
    } catch (e) {
      clearTimeout(timer);
      if (e instanceof Error && e.name === 'AbortError') {
        return {
          res: new Response(
            JSON.stringify({ ok: false, error: 'start_timeout' }),
            { status: 408, headers: { 'Content-Type': 'application/json' } }
          ),
          data: { ok: false, error: 'start_timeout' },
        };
      }
      return {
        res: new Response(
          JSON.stringify({ ok: false, error: 'network_unreachable' }),
          { status: 503, headers: { 'Content-Type': 'application/json' } }
        ),
        data: { ok: false, error: 'network_unreachable' },
      };
    }
    clearTimeout(timer);
    let data: {
      ok?: boolean;
      error?: string;
      callId?: string;
      signalingRoomId?: string;
      calleeUserId?: string;
      retryAfterMs?: number;
    };
    try {
      data = await readCircleApiJson<{
        ok?: boolean;
        error?: string;
        callId?: string;
        signalingRoomId?: string;
        calleeUserId?: string;
        retryAfterMs?: number;
      }>(res, 'dm-calls start');
    } catch (e) {
      return {
        res: new Response(
          JSON.stringify({ ok: false, error: 'invalid_server_response', detail: e instanceof Error ? e.message : String(e) }),
          { status: 502, headers: { 'Content-Type': 'application/json' } }
        ),
        data: { ok: false, error: 'invalid_server_response' },
      };
    }
    return { res, data };
  };

  const api = circleApiBaseUrl();
  let { res, data } = await tryStart(api);

  const apiHost = (() => {
    try {
      return new URL(api).hostname.toLowerCase();
    } catch {
      return '';
    }
  })();
  const isAlreadyLocalApi = apiHost === 'localhost' || apiHost === '127.0.0.1' || apiHost === '10.0.2.2';

  // Dev convenience: if current backend doesn't expose dm-calls yet (404), retry local API hosts.
  if (res.status === 404 && !isAlreadyLocalApi) {
    for (const fallback of localCircleApiFallbackCandidates(api)) {
      if (Date.now() - startedAt >= maxTotalMs) break;
      const next = await tryStart(fallback);
      res = next.res;
      data = next.data;
      if (res.ok && data.ok && data.callId && data.signalingRoomId) break;
    }
  }

  if (!res.ok || !data.ok || !data.callId || !data.signalingRoomId) {
    let fallback = `dm-calls start HTTP ${res.status}`;
    if (data.error === 'start_timeout') fallback = 'Call server timed out. Please try again.';
    if (data.error === 'network_unreachable') fallback = 'Cannot reach call server. Check internet/server.';
    const err = apiErrorOrHttpFallback(data.error, fallback);
    const e = new Error(err) as Error & { status?: number; retryAfterMs?: number; baseUrl?: string };
    e.status = res.status;
    e.baseUrl = api;
    if (typeof data.retryAfterMs === 'number') e.retryAfterMs = data.retryAfterMs;
    throw e;
  }
  return {
    callId: data.callId,
    signalingRoomId: data.signalingRoomId,
    calleeUserId: String(data.calleeUserId || ''),
  };
}

export async function acceptDmP2pCallApi(userId: string, callId: string): Promise<{ signalingRoomId: string }> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm-calls/${encodeURIComponent(callId)}/accept`, {
    method: 'POST',
    headers: sessionHeaders(userId),
  });
  const data = await readCircleApiJson<{ ok?: boolean; error?: string; signalingRoomId?: string }>(
    res,
    'dm-calls accept'
  );
  if (!res.ok || !data.ok || !data.signalingRoomId) {
    throw new Error(apiErrorOrHttpFallback(data.error, `dm-calls accept HTTP ${res.status}`));
  }
  return { signalingRoomId: data.signalingRoomId };
}

export async function declineDmP2pCallApi(userId: string, callId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm-calls/${encodeURIComponent(callId)}/decline`, {
    method: 'POST',
    headers: sessionHeaders(userId),
  });
  const data = await readCircleApiJson<{ ok?: boolean; error?: string }>(res, 'dm-calls decline');
  if (!res.ok || !data.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `dm-calls decline HTTP ${res.status}`));
  }
}

export async function cancelDmP2pCallApi(userId: string, callId: string): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm-calls/${encodeURIComponent(callId)}/cancel`, {
    method: 'POST',
    headers: sessionHeaders(userId),
  });
  const data = await readCircleApiJson<{ ok?: boolean; error?: string }>(res, 'dm-calls cancel');
  if (!res.ok || !data.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `dm-calls cancel HTTP ${res.status}`));
  }
}

export async function endDmP2pCallApi(userId: string, callId: string, durationMs: number): Promise<void> {
  const api = circleApiBaseUrl();
  const res = await fetch(`${api}/api/dm-calls/${encodeURIComponent(callId)}/end`, {
    method: 'POST',
    headers: sessionHeaders(userId),
    body: JSON.stringify({ durationMs }),
  });
  const data = await readCircleApiJson<{ ok?: boolean; error?: string }>(res, 'dm-calls end');
  if (!res.ok || !data.ok) {
    throw new Error(apiErrorOrHttpFallback(data.error, `dm-calls end HTTP ${res.status}`));
  }
}
