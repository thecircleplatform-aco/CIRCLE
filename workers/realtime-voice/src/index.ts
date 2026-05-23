/**
 * Circle RealtimeKit voice Worker (SFU token broker + Neon bookkeeping).
 *
 * Note on @cloudflare/realtime-agents: that package is aimed at **AI voice agents**
 * (Durable Objects + STT / LLM / TTS) using `RealtimeKitTransport`. Community "voice rooms"
 * are created with the **RealtimeKit REST API** (create meeting + add participant), which
 * is what this Worker implements. Add a separate DO-based agent if you need an AI copilot.
 */
import { verifyCircleAccessToken, readBearer } from './auth';
import { rtkAddParticipant, rtkCreateMeeting, rtkParticipantCustomId } from './cfRealtime';
import {
  createNeon,
  decrementOrEnd,
  insertSessionStart,
  bumpJoinCount,
  markSessionEnded,
  getActiveMeetingByCircle,
  getActiveSessionByMeeting,
} from './neon';
import { corsPreflight, json } from './http';
import { readBearer as readAdminBearer, signAdminJwt, verifyAdminJwt } from './adminJwt';

export interface Env {
  JWT_SECRET: string;
  CF_API_TOKEN: string;
  CF_ACCOUNT_ID: string;
  REALTIMEKIT_APP_ID: string;
  REALTIMEKIT_PRESET_NAME: string;
  /** Preset title for POST /joinRoom (joiners). Defaults to group_call_participant if unset. */
  REALTIMEKIT_PRESET_JOIN?: string;
  /** Comma/space-separated extra preset names; primary preset + these + `default` are tried in order. */
  REALTIMEKIT_PRESET_FALLBACK?: string;
  /** Optional dedicated host preset for **video** rooms (camera + mic). Falls back to REALTIMEKIT_PRESET_NAME. */
  REALTIMEKIT_PRESET_VIDEO_HOST?: string;
  /** Optional dedicated join preset for **video** rooms. Falls back to REALTIMEKIT_PRESET_JOIN. */
  REALTIMEKIT_PRESET_VIDEO_JOIN?: string;
  NEON_DATABASE_URL: string;
  ADMIN_JWT_SECRET: string;
  PUBLIC_R2_BASE_URL: string;
  PUBLIC_R2: R2Bucket;
  /** Optional JSON string: R2 via S3-compatible storage_config (see README in repo root comment block) */
  RTK_RECORDING_CONFIG_JSON?: string;
}

async function requireUser(request: Request, env: Env) {
  const token = readBearer(request);
  const v = await verifyCircleAccessToken(token, env.JWT_SECRET);
  if (!v) return null;
  return v;
}

async function requireAdmin(request: Request, env: Env) {
  const tok = readAdminBearer(request);
  const v = await verifyAdminJwt(tok, env.ADMIN_JWT_SECRET);
  if (!v) return null;
  return v;
}

function presetFallbacks(env: Env): string[] {
  const raw = env.REALTIMEKIT_PRESET_FALLBACK?.trim();
  const fromEnv = raw ? raw.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean) : [];
  return [...fromEnv, 'default'];
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    if (request.method === 'OPTIONS') {
      return corsPreflight();
    }

    const url = new URL(request.url);
    const path = url.pathname.replace(/\/$/, '') || '/';

    try {
      const sql = createNeon(env.NEON_DATABASE_URL);
      const accountId = env.CF_ACCOUNT_ID;
      const appId = env.REALTIMEKIT_APP_ID;
      const presetHost = env.REALTIMEKIT_PRESET_NAME;
      const presetJoin = (env.REALTIMEKIT_PRESET_JOIN || 'group_call_participant').trim();
      const presetCandidates = presetFallbacks(env);
      const cfTok = env.CF_API_TOKEN;

      if (path === '/admin/login' && request.method === 'POST') {
        const body = (await request.json().catch(() => ({}))) as { email?: string; password?: string };
        const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
        const password = typeof body.password === 'string' ? body.password : '';
        if (!email || !password) return json({ ok: false, error: 'email_and_password_required' }, 400);

        const rows = await sql<{
          id: string;
          email: string;
          is_admin: boolean;
        }[]>`
          SELECT id::text AS id, email, is_admin
          FROM users
          WHERE email = ${email}
            AND is_admin = TRUE
            AND password_hash IS NOT NULL
            AND password_hash = crypt(${password}, password_hash)
          LIMIT 1
        `;
        const admin = rows[0];
        if (!admin) return json({ ok: false, error: 'invalid_credentials' }, 401);

        const token = await signAdminJwt({ adminId: admin.id, email: admin.email, secret: env.ADMIN_JWT_SECRET });
        return json({ ok: true, token, adminId: admin.id, email: admin.email });
      }

      if (path === '/admin/users/lookup' && request.method === 'POST') {
        const admin = await requireAdmin(request, env);
        if (!admin) return json({ ok: false, error: 'unauthorized' }, 401);
        const body = (await request.json().catch(() => ({}))) as { customId?: string };
        const customId = typeof body.customId === 'string' ? body.customId.trim().toUpperCase() : '';
        if (!customId) return json({ ok: false, error: 'customId_required' }, 400);
        const rows = await sql<{ id: string; custom_id: string; name: string; avatar_url: string | null }[]>`
          SELECT id::text AS id, custom_id, name, avatar_url
          FROM users
          WHERE custom_id = ${customId}
          LIMIT 1
        `;
        const u = rows[0] ?? null;
        return json({ ok: true, user: u });
      }

      if (path === '/admin/chats/getOrCreate' && request.method === 'POST') {
        const admin = await requireAdmin(request, env);
        if (!admin) return json({ ok: false, error: 'unauthorized' }, 401);
        const body = (await request.json().catch(() => ({}))) as { user1CustomId?: string; user2CustomId?: string };
        const a = typeof body.user1CustomId === 'string' ? body.user1CustomId.trim().toUpperCase() : '';
        const b = typeof body.user2CustomId === 'string' ? body.user2CustomId.trim().toUpperCase() : '';
        if (!a || !b || a === b) return json({ ok: false, error: 'two_distinct_custom_ids_required' }, 400);

        const users = await sql<{ id: string; custom_id: string }[]>`
          SELECT id::text AS id, custom_id
          FROM users
          WHERE custom_id IN (${a}, ${b})
        `;
        if (users.length !== 2) return json({ ok: false, error: 'user_not_found' }, 404);
        const ua = users.find((u) => u.custom_id === a)!;
        const ub = users.find((u) => u.custom_id === b)!;
        const [user1, user2] = ua.id < ub.id ? [ua.id, ub.id] : [ub.id, ua.id];

        const existing = await sql<{ id: string }[]>`
          SELECT id::text AS id
          FROM private_chats
          WHERE user1_id = ${user1}::uuid AND user2_id = ${user2}::uuid
          LIMIT 1
        `;
        if (existing[0]) return json({ ok: true, chatId: existing[0].id, created: false });

        const inserted = await sql<{ id: string }[]>`
          INSERT INTO private_chats (user1_id, user2_id)
          VALUES (${user1}::uuid, ${user2}::uuid)
          ON CONFLICT (user1_id, user2_id) DO UPDATE SET last_message_at = private_chats.last_message_at
          RETURNING id::text AS id
        `;
        return json({ ok: true, chatId: inserted[0]?.id, created: true });
      }

      if (path === '/admin/r2/upload' && request.method === 'POST') {
        const admin = await requireAdmin(request, env);
        if (!admin) return json({ ok: false, error: 'unauthorized' }, 401);

        const form = await request.formData().catch(() => null);
        if (!form) return json({ ok: false, error: 'multipart_form_required' }, 400);
        const kind = String(form.get('kind') ?? '');
        const id = String(form.get('id') ?? '').trim();
        const file = form.get('file');
        if (!id || (kind !== 'user' && kind !== 'circle')) return json({ ok: false, error: 'invalid_kind_or_id' }, 400);
        if (!(file instanceof File)) return json({ ok: false, error: 'file_required' }, 400);

        const ext = guessExt(file.type) ?? 'bin';
        const key = `avatars/${kind}s/${id}.${ext}`;
        await env.PUBLIC_R2.put(key, file.stream(), {
          httpMetadata: { contentType: file.type || 'application/octet-stream' },
        });
        const publicUrl = joinUrl(env.PUBLIC_R2_BASE_URL, key);
        return json({ ok: true, key, publicUrl });
      }

      if (path === '/createRoom' && request.method === 'POST') {
        const user = await requireUser(request, env);
        if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
        const body = (await request.json().catch(() => ({}))) as {
          title?: string;
          circleId?: string | null;
          recordOnStart?: boolean;
          /** 'voice' (audio-only) | 'video' (camera + mic). Defaults to 'voice'. */
          kind?: string;
          maxParticipants?: number;
          visibility?: string;
          waitingRoom?: boolean;
        };
        const isVideo = String(body.kind || 'voice').trim().toLowerCase() === 'video';
        const callKind = isVideo ? 'circle_video' : 'circle';
        const maxP = Math.min(
          isVideo ? 12 : 50,
          Math.max(2, Number(body.maxParticipants) || (isVideo ? 12 : 50))
        );
        const title = typeof body.title === 'string' ? body.title : isVideo ? 'Video room' : 'Voice room';
        const circleId = body.circleId != null ? String(body.circleId) : null;

        let recordingConfig: Record<string, unknown> | undefined;
        if (env.RTK_RECORDING_CONFIG_JSON) {
          try {
            recordingConfig = JSON.parse(env.RTK_RECORDING_CONFIG_JSON) as Record<string, unknown>;
          } catch {
            return json({ ok: false, error: 'invalid_RTK_RECORDING_CONFIG_JSON' }, 400);
          }
        }

        const meeting = await rtkCreateMeeting({
          accountId,
          appId,
          apiToken: cfTok,
          title,
          recordOnStart: Boolean(body.recordOnStart),
          recordingConfig,
        });

        const customId = await rtkParticipantCustomId(user.userId);
        const presetForHost = isVideo
          ? (env.REALTIMEKIT_PRESET_VIDEO_HOST?.trim() || presetHost)
          : presetHost;
        const participant = await rtkAddParticipant({
          accountId,
          appId,
          apiToken: cfTok,
          meetingId: meeting.id,
          customParticipantId: customId,
          presetName: presetForHost,
          presetCandidates,
          name: user.userId,
        });

        await insertSessionStart(sql, {
          meetingId: meeting.id,
          title,
          circleId,
          hostUserId: user.userId,
          callKind,
          maxParticipants: maxP,
          visibility: body.visibility?.trim() || 'circle',
          waitingRoom: Boolean(body.waitingRoom),
        });

        return json({
          ok: true,
          meetingId: meeting.id,
          /** RealtimeKit "auth token" (client passes to `initMeeting` / `RealtimeKitClient.init`). */
          authToken: participant.token,
          participantId: participant.id,
          kind: isVideo ? 'video' : 'voice',
        });
      }

      if (path === '/createDirectCall' && request.method === 'POST') {
        const user = await requireUser(request, env);
        if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
        const body = (await request.json().catch(() => ({}))) as { peerUserId?: string; title?: string };
        const peerUserId = typeof body.peerUserId === 'string' ? body.peerUserId.trim() : '';
        if (!peerUserId.trim()) {
          return json({ ok: false, error: 'peerUserId_required' }, 400);
        }
        if (peerUserId === user.userId) {
          return json({ ok: false, error: 'cannot_call_self' }, 400);
        }
        const title =
          typeof body.title === 'string' && body.title.trim()
            ? body.title.trim().slice(0, 120)
            : 'Direct call';

        let recordingConfig: Record<string, unknown> | undefined;
        if (env.RTK_RECORDING_CONFIG_JSON) {
          try {
            recordingConfig = JSON.parse(env.RTK_RECORDING_CONFIG_JSON) as Record<string, unknown>;
          } catch {
            return json({ ok: false, error: 'invalid_RTK_RECORDING_CONFIG_JSON' }, 400);
          }
        }

        const meeting = await rtkCreateMeeting({
          accountId,
          appId,
          apiToken: cfTok,
          title,
          recordOnStart: false,
          recordingConfig,
        });

        const customId = await rtkParticipantCustomId(user.userId);
        const participant = await rtkAddParticipant({
          accountId,
          appId,
          apiToken: cfTok,
          meetingId: meeting.id,
          customParticipantId: customId,
          presetName: presetHost,
          presetCandidates,
          name: user.userId,
        });

        await insertSessionStart(sql, {
          meetingId: meeting.id,
          title,
          circleId: null,
          hostUserId: user.userId,
          peerUserId,
          callKind: 'direct',
        });

        return json({
          ok: true,
          meetingId: meeting.id,
          authToken: participant.token,
          participantId: participant.id,
        });
      }

      if (path === '/joinRoom' && request.method === 'POST') {
        const user = await requireUser(request, env);
        if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
        const body = (await request.json().catch(() => ({}))) as {
          meetingId?: string;
          circleId?: string;
          kind?: string;
        };
        let meetingId = typeof body.meetingId === 'string' ? body.meetingId.trim() : '';
        const circleId = typeof body.circleId === 'string' ? body.circleId.trim() : '';
        const wantVideo = String(body.kind || '').trim().toLowerCase() === 'video';

        if (!meetingId && !circleId) {
          return json({ ok: false, error: 'meetingId_or_circleId_required' }, 400);
        }

        let resolvedKind: 'circle' | 'circle_video' | 'direct' = wantVideo ? 'circle_video' : 'circle';
        if (!meetingId && circleId) {
          const active = await getActiveMeetingByCircle(sql, circleId, wantVideo ? 'circle_video' : 'circle');
          if (!active?.meetingId) return json({ ok: false, error: 'active_meeting_not_found' }, 404);
          if (active.participantCount >= active.maxParticipants) {
            return json({ ok: false, error: 'room_full', maxParticipants: active.maxParticipants }, 409);
          }
          meetingId = active.meetingId;
        } else {
          const active = await getActiveSessionByMeeting(sql, meetingId);
          if (!active) return json({ ok: false, error: 'meeting_not_found' }, 404);
          resolvedKind = active.callKind;
          if (active.callKind === 'direct') {
            const allowed =
              user.userId === active.hostUserId ||
              (active.peerUserId != null && user.userId === active.peerUserId);
            if (!allowed) return json({ ok: false, error: 'forbidden' }, 403);
          }
          if (active.participantCount >= active.maxParticipants) {
            return json({ ok: false, error: 'room_full' }, 409);
          }
        }

        const customId = await rtkParticipantCustomId(user.userId);
        const presetForJoin =
          resolvedKind === 'circle_video'
            ? (env.REALTIMEKIT_PRESET_VIDEO_JOIN?.trim() || presetJoin)
            : presetJoin;
        const participant = await rtkAddParticipant({
          accountId,
          appId,
          apiToken: cfTok,
          meetingId,
          customParticipantId: customId,
          presetName: presetForJoin,
          presetCandidates,
          name: user.userId,
        });

        await bumpJoinCount(sql, meetingId);

        return json({
          ok: true,
          meetingId,
          authToken: participant.token,
          participantId: participant.id,
          kind: resolvedKind === 'circle_video' ? 'video' : resolvedKind === 'direct' ? 'direct' : 'voice',
        });
      }

      if (path === '/leaveRoom' && request.method === 'POST') {
        const user = await requireUser(request, env);
        if (!user) return json({ ok: false, error: 'unauthorized' }, 401);
        const body = (await request.json().catch(() => ({}))) as { meetingId?: string; endForEveryone?: boolean };
        const meetingId = typeof body.meetingId === 'string' ? body.meetingId.trim() : '';
        if (!meetingId) return json({ ok: false, error: 'meetingId_required' }, 400);

        if (body.endForEveryone) {
          await markSessionEnded(sql, meetingId);
        } else {
          await decrementOrEnd(sql, meetingId);
        }

        return json({ ok: true });
      }

      if (path === '/health' && request.method === 'GET') {
        return json({
          ok: true,
          service: 'circle-realtime-voice',
          routes: ['admin/login', 'admin/users/lookup', 'createRoom', 'createDirectCall', 'joinRoom', 'leaveRoom'],
        });
      }

      /** Opening the worker hostname in a browser is GET `/` — respond OK so deploy checks aren’t confused with failure. */
      if (path === '/' && request.method === 'GET') {
        return json({
          ok: true,
          service: 'circle-realtime-voice',
          note: 'Voice APIs use POST /createDirectCall, /createRoom, /joinRoom, /leaveRoom (Bearer Circle access JWT).',
          health: '/health',
        });
      }

      return json({ ok: false, error: 'not_found' }, 404);
    } catch (e) {
      const message = e instanceof Error ? e.message : String(e);
      return json({ ok: false, error: message }, 500);
    }
  },
};

function joinUrl(base: string, path: string): string {
  const b = (base || '').replace(/\/+$/, '');
  const p = (path || '').replace(/^\/+/, '');
  if (!b) return `/${p}`;
  return `${b}/${p}`;
}

function guessExt(contentType: string): string | null {
  const ct = (contentType || '').toLowerCase();
  if (ct.includes('png')) return 'png';
  if (ct.includes('jpeg') || ct.includes('jpg')) return 'jpg';
  if (ct.includes('webp')) return 'webp';
  if (ct.includes('gif')) return 'gif';
  if (ct.includes('heic')) return 'heic';
  if (ct.includes('mp4')) return 'mp4';
  return null;
}
