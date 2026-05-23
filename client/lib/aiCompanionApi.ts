import { io, type Socket } from 'socket.io-client';
import { Platform } from 'react-native';
import { circleApiBaseUrl, localCircleApiFallbackCandidates } from './circleApiEnv';
import { getMemoryAccessToken, sessionHeaders } from './circleSession';

export type AiGeminiHistoryTurn = { role: 'user' | 'assistant'; text: string };

const USE_HTTP_AFTER_SOCKET = '__circle_ai_use_http__';

/** Apply each streamed chunk without React 18 batching it away on web. */
function deliverStreamDelta(onDelta: (text: string) => void, text: string) {
  if (Platform.OS === 'web') {
    try {
      const { flushSync } = require('react-dom') as typeof import('react-dom');
      flushSync(() => onDelta(text));
      return;
    } catch {
      /* */
    }
  }
  onDelta(text);
}

function newStreamRid(): string {
  try {
    const c = (globalThis as unknown as { crypto?: { randomUUID?: () => string } }).crypto;
    if (typeof c?.randomUUID === 'function') return c.randomUUID();
  } catch {
    /* */
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`;
}

function humanizeGeminiFailedReason(reason: string): Error {
  const low = reason.toLowerCase();
  if (/deepseek|api\.deepseek/.test(low)) {
    if (/api\s*key|expired|invalid|unauthorized|authentication/.test(low)) {
      return new Error(
        'DeepSeek API key on the server is missing or invalid. Set DEEPSEEK_API_KEY in server/.env and restart the API.'
      );
    }
    return new Error(reason.length > 400 ? `${reason.slice(0, 400)}…` : reason);
  }
  if (/api\s*key.*expired|expired.*api\s*key/i.test(reason)) {
    return new Error(
      'Server text AI uses DeepSeek. Add DEEPSEEK_API_KEY to server/.env (Gemini is only needed for photo AI). Restart the API after saving.'
    );
  }
  return new Error(reason.length > 400 ? `${reason.slice(0, 400)}…` : reason);
}

function makeSocketAiError(rec: Record<string, unknown>, intent: 'companion' | 'support' | undefined): Error {
  const err = String(rec.error || '');
  const reason = String(rec.reason || '').trim();
  if (err === 'unauthorized') return new Error('Session expired — sign in again.');
  if (err === 'rate_limited') return new Error('Too many AI requests — try again shortly.');
  if (err === 'payload_too_large') return new Error(USE_HTTP_AFTER_SOCKET);
  if (err === 'ai_support_not_configured') {
    return new Error(reason || 'AI Support is not configured on this Circle server yet.');
  }
  if (err === 'ai_support_photo_disabled') {
    return new Error(reason || 'Photo messages are not enabled for AI Support on this server yet.');
  }
  if (err === 'gemini_not_configured') {
    const hint =
      intent === 'support'
        ? 'The Circle API still needs Gemini (or DeepSeek for text) enabled on the server.'
        : 'Ask your administrator to enable AI on the Circle API.';
    return new Error(`AI is not enabled on this server yet. ${hint}`);
  }
  if (err === 'gemini_failed' && reason) {
    return humanizeGeminiFailedReason(reason);
  }
  if (err === 'bad_request') return new Error('Bad request');
  return new Error(reason || err || 'AI stream failed');
}

type StreamInput = {
  userId: string;
  history: AiGeminiHistoryTurn[];
  message?: string;
  imageBase64?: string;
  imageMimeType?: string;
  intent?: 'companion' | 'support';
  onDelta: (accumulated: string) => void;
};

/**
 * Streams deltas over Socket.IO (same port as the API). Avoids HTTP buffering issues with SSE.
 * Listeners MUST be attached before `emit` — otherwise the first deltas can arrive before `.on` runs.
 */
async function streamCircleAiOverSocket(base: string, input: StreamInput): Promise<string> {
  const token = getMemoryAccessToken()?.trim();
  if (!token) throw new Error('not_authenticated');

  const rid = newStreamRid();
  const intent = input.intent === 'support' ? 'support' : 'companion';

  const socket: Socket = io(base, {
    transports: ['websocket', 'polling'],
    timeout: 14_000,
    reconnection: false,
    forceNew: true,
  });

  try {
    await new Promise<void>((resolve, reject) => {
      const t = setTimeout(() => {
        socket.close();
        reject(new Error('socket_connect_timeout'));
      }, 14_000);
      socket.once('connect', () => {
        clearTimeout(t);
        resolve();
      });
      socket.once('connect_error', (err: Error) => {
        clearTimeout(t);
        reject(err instanceof Error ? err : new Error(String(err)));
      });
    });

    const out = await new Promise<string>((resolve, reject) => {
      let settled = false;
      let deadline: ReturnType<typeof setTimeout> | undefined;
      let stall: ReturnType<typeof setTimeout> | undefined;

      const safeClose = () => {
        try {
          socket.close();
        } catch {
          /* */
        }
      };

      const cleanup = () => {
        socket.off('circle_ai_stream_delta', onDelta);
        socket.off('circle_ai_stream_done', onDone);
        socket.off('circle_ai_stream_error', onErr);
        if (deadline) clearTimeout(deadline);
        if (stall) clearTimeout(stall);
      };

      const finishReject = (err: Error) => {
        if (settled) return;
        settled = true;
        cleanup();
        safeClose();
        reject(err);
      };

      const finishResolve = (reply: string) => {
        if (settled) return;
        settled = true;
        cleanup();
        safeClose();
        resolve(reply);
      };

      const onDelta = (msg: unknown) => {
        const o = msg && typeof msg === 'object' ? (msg as Record<string, unknown>) : {};
        if (o.rid !== rid) return;
        if (typeof o.reply === 'string') deliverStreamDelta(input.onDelta, o.reply);
      };

      const onDone = (msg: unknown) => {
        const o = msg && typeof msg === 'object' ? (msg as Record<string, unknown>) : {};
        if (o.rid !== rid) return;
        const reply = typeof o.reply === 'string' ? o.reply.trim() : '';
        if (!reply.length) finishReject(new Error('empty_model_output'));
        else finishResolve(reply);
      };

      const onErr = (msg: unknown) => {
        const o = msg && typeof msg === 'object' ? (msg as Record<string, unknown>) : {};
        if (o.rid !== rid) return;
        finishReject(makeSocketAiError(o, input.intent));
      };

      socket.on('circle_ai_stream_delta', onDelta);
      socket.on('circle_ai_stream_done', onDone);
      socket.on('circle_ai_stream_error', onErr);

      deadline = setTimeout(() => {
        finishReject(new Error('ai_stream_timeout'));
      }, 120_000);

      stall = setTimeout(() => {
        finishReject(new Error('socket_ack_timeout'));
      }, 8_000);

      socket.emit(
        'circle_ai_stream',
        {
          rid,
          accessToken: token,
          history: input.history,
          message: input.message ?? '',
          imageMimeType: input.imageMimeType ?? '',
          imageBase64: input.imageBase64 ?? '',
          intent,
        },
        (ack: unknown) => {
          if (stall) clearTimeout(stall);
          const a = ack && typeof ack === 'object' ? (ack as Record<string, unknown>) : {};
          if (a.ok === true) {
            return;
          }
          finishReject(
            makeSocketAiError(
              { error: String(a.error || 'socket_rejected'), reason: String(a.reason || '') },
              input.intent
            )
          );
        }
      );
    });

    return out;
  } catch (e) {
    try {
      socket.close();
    } catch {
      /* */
    }
    throw e;
  }
}

export async function aiCompanionGeminiRequest(input: {
  userId: string;
  history: AiGeminiHistoryTurn[];
  message?: string;
  imageBase64?: string;
  imageMimeType?: string;
  /** `support` uses a help-oriented system prompt on the server (same GEMINI_API_KEY). */
  intent?: 'companion' | 'support';
}): Promise<string> {
  const primary = circleApiBaseUrl().replace(/\/+$/, '');
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  const body = JSON.stringify({
    history: input.history,
    message: input.message ?? '',
    imageMimeType: input.imageMimeType ?? '',
    imageBase64: input.imageBase64 ?? '',
    intent: input.intent === 'support' ? 'support' : 'companion',
  });

  let lastDetail = '';
  for (const api of bases) {
    const base = api.replace(/\/+$/, '');
    const res = await fetch(`${base}/api/ai-companion/gemini`, {
      method: 'POST',
      headers: { ...sessionHeaders(input.userId), 'Content-Type': 'application/json' },
      body,
    });
    let j: unknown = null;
    try {
      j = await res.json();
    } catch {
      j = null;
    }
    const rec = j && typeof j === 'object' ? (j as Record<string, unknown>) : {};
    const ok = rec.ok === true;
    const reply = typeof rec.reply === 'string' ? rec.reply : '';
    if (ok && reply.trim()) return reply.trim();

    const errCode = typeof rec.error === 'string' ? rec.error : '';
    const errReason = typeof rec.reason === 'string' ? rec.reason : '';
    const detail = `${errReason || errCode || `HTTP ${res.status}`}`.trim();
    lastDetail = detail;

    if (res.status === 404 && errCode === 'not_found' && base === primary) {
      continue;
    }

    if (!res.ok && res.status === 404) {
      throw new Error(
        `${detail || 'not_found'} — Circle could not reach this feature on that server. If you are developing, run the API on port 3004 or set EXPO_PUBLIC_CIRCLE_API_URL in client/.env.`
      );
    }
    if (!res.ok && res.status === 503 && String(rec.error) === 'ai_support_not_configured') {
      const r = typeof rec.reason === 'string' && rec.reason.trim() ? rec.reason.trim() : '';
      throw new Error(r || 'AI Support is not configured on this Circle server yet.');
    }
    if (!res.ok && res.status === 503 && String(rec.error) === 'ai_support_photo_disabled') {
      const r = typeof rec.reason === 'string' && rec.reason.trim() ? rec.reason.trim() : '';
      throw new Error(r || 'Photo messages are not enabled for AI Support on this server yet.');
    }
    if (!res.ok && res.status === 503 && String(rec.error) === 'gemini_not_configured') {
      const hint =
        input.intent === 'support'
          ? 'The Circle API still needs Gemini (or DeepSeek for text) enabled on the server.'
          : 'Ask your administrator to enable AI on the Circle API.';
      throw new Error(`AI is not enabled on this server yet. ${hint}`);
    }
    if (!res.ok && res.status === 429) throw new Error('Too many AI requests — try again shortly.');
    if (!res.ok && errCode === 'gemini_failed' && errReason) {
      throw humanizeGeminiFailedReason(errReason);
    }
    throw new Error(detail || 'AI request failed');
  }

  throw new Error(
    lastDetail ||
      'Could not reach the AI service. For local development, start the Circle server (port 3004) or set EXPO_PUBLIC_CIRCLE_API_URL.'
  );
}

function throwFromAiCompanionErrorPayload(
  res: Response,
  rec: Record<string, unknown>,
  intent: 'companion' | 'support' | undefined
): never {
  const errCode = typeof rec.error === 'string' ? rec.error : '';
  const errReason = typeof rec.reason === 'string' ? rec.reason : '';
  const detail = `${errReason || errCode || `HTTP ${res.status}`}`.trim();
  if (!res.ok && res.status === 404) {
    throw new Error(
      `${detail || 'not_found'} — Circle could not reach this feature on that server. If you are developing, run the API on port 3004 or set EXPO_PUBLIC_CIRCLE_API_URL in client/.env.`
    );
  }
  if (!res.ok && res.status === 503 && String(rec.error) === 'ai_support_not_configured') {
    const r = typeof rec.reason === 'string' && rec.reason.trim() ? rec.reason.trim() : '';
    throw new Error(r || 'AI Support is not configured on this Circle server yet.');
  }
  if (!res.ok && res.status === 503 && String(rec.error) === 'ai_support_photo_disabled') {
    const r = typeof rec.reason === 'string' && rec.reason.trim() ? rec.reason.trim() : '';
    throw new Error(r || 'Photo messages are not enabled for AI Support on this server yet.');
  }
  if (!res.ok && res.status === 503 && String(rec.error) === 'gemini_not_configured') {
    const hint =
      intent === 'support'
        ? 'The Circle API still needs Gemini (or DeepSeek for text) enabled on the server.'
        : 'Ask your administrator to enable AI on the Circle API.';
    throw new Error(`AI is not enabled on this server yet. ${hint}`);
  }
  if (!res.ok && res.status === 429) throw new Error('Too many AI requests — try again shortly.');
  if (!res.ok && errCode === 'gemini_failed' && errReason) {
    throw humanizeGeminiFailedReason(errReason);
  }
  throw new Error(detail || 'AI request failed');
}

function throwFromStreamEvent(rec: Record<string, unknown>, intent: 'companion' | 'support' | undefined): never {
  const errCode = typeof rec.error === 'string' ? rec.error : '';
  const errReason = typeof rec.reason === 'string' ? rec.reason : '';
  if (String(rec.error) === 'ai_support_not_configured') {
    const r = errReason.trim() ? errReason.trim() : '';
    throw new Error(r || 'AI Support is not configured on this Circle server yet.');
  }
  if (String(rec.error) === 'ai_support_photo_disabled') {
    const r = errReason.trim() ? errReason.trim() : '';
    throw new Error(r || 'Photo messages are not enabled for AI Support on this server yet.');
  }
  if (String(rec.error) === 'gemini_not_configured') {
    const hint =
      intent === 'support'
        ? 'The Circle API still needs Gemini (or DeepSeek for text) enabled on the server.'
        : 'Ask your administrator to enable AI on the Circle API.';
    throw new Error(`AI is not enabled on this server yet. ${hint}`);
  }
  if (errCode === 'gemini_failed' && errReason) {
    throw humanizeGeminiFailedReason(errReason);
  }
  if (String(rec.error) === 'bad_request') throw new Error('Bad request');
  throw new Error(errReason || errCode || 'AI stream failed');
}

/**
 * Streams assistant text over SSE (`/api/ai-companion/gemini-stream`). Falls back to {@link aiCompanionGeminiRequest} if the response body is not readable as a stream.
 */
export async function aiCompanionGeminiStreamRequest(input: {
  userId: string;
  history: AiGeminiHistoryTurn[];
  message?: string;
  imageBase64?: string;
  imageMimeType?: string;
  intent?: 'companion' | 'support';
  onDelta: (accumulated: string) => void;
}): Promise<string> {
  const intent = input.intent === 'support' ? 'support' : 'companion';
  const primary = circleApiBaseUrl().replace(/\/+$/, '');
  const bases = [primary, ...localCircleApiFallbackCandidates(primary)];
  const imgLen = String(input.imageBase64 || '').length;
  const memTok = getMemoryAccessToken()?.trim();

  if (memTok && imgLen < 650_000) {
    for (const api of bases) {
      const base = api.replace(/\/+$/, '');
      try {
        return await streamCircleAiOverSocket(base, input);
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        if (msg === USE_HTTP_AFTER_SOCKET) break;
        if (msg === 'not_authenticated') break;
        const transient =
          msg === 'socket_connect_timeout' ||
          msg === 'socket_ack_timeout' ||
          msg === 'ai_stream_timeout' ||
          msg.includes('ECONNREFUSED') ||
          msg.includes('xhr poll error') ||
          msg.includes('websocket error') ||
          msg.includes('NetworkError') ||
          msg.includes('Failed to fetch');
        if (transient) continue;
        throw e instanceof Error ? e : new Error(msg);
      }
    }
  }

  const body = JSON.stringify({
    history: input.history,
    message: input.message ?? '',
    imageMimeType: input.imageMimeType ?? '',
    imageBase64: input.imageBase64 ?? '',
    intent,
  });

  let lastDetail = '';
  for (const api of bases) {
    const base = api.replace(/\/+$/, '');
    const res = await fetch(`${base}/api/ai-companion/gemini-stream`, {
      method: 'POST',
      headers: { ...sessionHeaders(input.userId), 'Content-Type': 'application/json' },
      body,
    });

    if (!res.ok) {
      let j: unknown = null;
      try {
        j = await res.json();
      } catch {
        j = null;
      }
      const rec = j && typeof j === 'object' ? (j as Record<string, unknown>) : {};
      const errCode = typeof rec.error === 'string' ? rec.error : '';
      const errReason = typeof rec.reason === 'string' ? rec.reason : '';
      lastDetail = `${errReason || errCode || `HTTP ${res.status}`}`.trim();

      // Deployed APIs may not have `/gemini-stream` yet; same server usually has `/gemini`.
      if (
        res.status === 404 &&
        (errCode === 'not_found' || errCode === '' || String(rec.error || '').toLowerCase() === 'not found')
      ) {
        const out = await aiCompanionGeminiRequest({
          userId: input.userId,
          history: input.history,
          message: input.message,
          imageBase64: input.imageBase64,
          imageMimeType: input.imageMimeType,
          intent: input.intent,
        });
        deliverStreamDelta(input.onDelta, out);
        return out;
      }
      throwFromAiCompanionErrorPayload(res, rec, input.intent);
    }

    const ct = res.headers.get('content-type') || '';
    const reader = res.body && typeof res.body.getReader === 'function' ? res.body.getReader() : null;
    if (!ct.includes('event-stream') || !reader) {
      const out = await aiCompanionGeminiRequest({
        userId: input.userId,
        history: input.history,
        message: input.message,
        imageBase64: input.imageBase64,
        imageMimeType: input.imageMimeType,
        intent: input.intent,
      });
      deliverStreamDelta(input.onDelta, out);
      return out;
    }

    const dec = new TextDecoder();
    let carry = '';
    let finalText = '';
    const handleEvent = (msg: Record<string, unknown>): string | null => {
      if (msg.ok === false) {
        throwFromStreamEvent(msg, input.intent);
      }
      if (typeof msg.reply === 'string') {
        finalText = msg.reply;
        deliverStreamDelta(input.onDelta, finalText);
      }
      if (msg.done === true && msg.ok === true) {
        const out = (typeof msg.reply === 'string' ? msg.reply : finalText).trim();
        if (!out.length) throw new Error('empty_model_output');
        return out;
      }
      return null;
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      carry += dec.decode(value, { stream: true });
      let sep: number;
      while ((sep = carry.indexOf('\n\n')) >= 0) {
        const block = carry.slice(0, sep);
        carry = carry.slice(sep + 2);
        const dataLine = block.split(/\r?\n/).find((l) => l.trimStart().startsWith('data:'));
        if (!dataLine) continue;
        const jsonStr = dataLine.replace(/^\s*data:\s*/i, '').trim();
        if (!jsonStr || jsonStr === '[DONE]') continue;
        try {
          const finished = handleEvent(JSON.parse(jsonStr) as Record<string, unknown>);
          if (finished != null) return finished;
        } catch (e) {
          if (e instanceof SyntaxError) continue;
          throw e;
        }
      }
    }

    const tail = carry.trim();
    if (tail) {
      const dataLine = tail.split(/\r?\n/).find((l) => l.trimStart().startsWith('data:'));
      if (dataLine) {
        const jsonStr = dataLine.replace(/^\s*data:\s*/i, '').trim();
        if (jsonStr && jsonStr !== '[DONE]') {
          try {
            const finished = handleEvent(JSON.parse(jsonStr) as Record<string, unknown>);
            if (finished != null) return finished;
          } catch (e) {
            if (e instanceof SyntaxError) {
              /* tail may be truncated */
            } else {
              throw e;
            }
          }
        }
      }
    }

    const out = finalText.trim();
    if (out.length) return out;
    throw new Error(lastDetail || 'AI stream ended without a reply');
  }

  throw new Error(
    lastDetail ||
      'Could not reach the AI service. For local development, start the Circle server (port 3004) or set EXPO_PUBLIC_CIRCLE_API_URL.'
  );
}
