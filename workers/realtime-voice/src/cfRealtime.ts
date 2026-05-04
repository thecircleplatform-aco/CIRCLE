const CF_API = 'https://api.cloudflare.com/client/v4';

type CfEnvelope<T> = { success: boolean; errors?: { message: string }[]; result?: T; data?: T };

function pickPayload<T>(json: CfEnvelope<T>): T | undefined {
  return json.result ?? json.data;
}

function meetingIdFromPayload(payload: unknown): string | undefined {
  if (payload && typeof payload === 'object' && 'id' in payload) {
    const id = (payload as { id?: unknown }).id;
    if (typeof id === 'string' && id.trim()) return id.trim();
  }
  return undefined;
}

/**
 * RealtimeKit expects a stable client-generated id; long UUID-style strings avoid validation edge cases.
 */
export async function rtkParticipantCustomId(userId: string): Promise<string> {
  const enc = new TextEncoder().encode(`circle_user:${userId}`);
  const buf = await crypto.subtle.digest('SHA-256', enc);
  const bytes = new Uint8Array(buf).slice(0, 16);
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20, 32)}`;
}

export async function rtkCreateMeeting(opts: {
  accountId: string;
  appId: string;
  apiToken: string;
  title?: string;
  /** Optional: start server-side recording / egress when first participant joins */
  recordOnStart?: boolean;
  recordingConfig?: Record<string, unknown>;
}): Promise<{ id: string }> {
  const url = `${CF_API}/accounts/${opts.accountId}/realtime/kit/${opts.appId}/meetings`;
  const body: Record<string, unknown> = {
    /** Without ACTIVE, Cloudflare may create an INACTIVE meeting → addParticipant returns Not Found. */
    status: 'ACTIVE',
  };
  if (opts.title) body.title = opts.title;
  if (opts.recordOnStart != null) body.record_on_start = opts.recordOnStart;
  if (opts.recordingConfig) body.recording_config = opts.recordingConfig;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify(body),
  });
  const json = (await res.json()) as CfEnvelope<{ id: string }>;
  const payload = pickPayload(json);
  const id = meetingIdFromPayload(payload);
  if (!json.success || !id) {
    const msg = json.errors?.map((e) => e.message).join('; ') || res.statusText;
    throw new Error(`createMeeting: ${msg}`);
  }
  return { id };
}

async function rtkAddParticipantOnce(opts: {
  accountId: string;
  appId: string;
  apiToken: string;
  meetingId: string;
  customParticipantId: string;
  presetName: string;
  name?: string;
  picture?: string | null;
}): Promise<{ id: string; token: string }> {
  const url = `${CF_API}/accounts/${opts.accountId}/realtime/kit/${opts.appId}/meetings/${encodeURIComponent(
    opts.meetingId
  )}/participants`;
  const res = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${opts.apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      custom_participant_id: opts.customParticipantId,
      preset_name: opts.presetName,
      ...(opts.name ? { name: opts.name } : {}),
      ...(opts.picture ? { picture: opts.picture } : {}),
    }),
  });
  const text = await res.text();
  let json: CfEnvelope<{ id: string; token: string }>;
  try {
    json = JSON.parse(text) as CfEnvelope<{ id: string; token: string }>;
  } catch {
    throw new Error(`addParticipant: non-JSON (${res.status}) ${text.slice(0, 200)}`);
  }
  const payload = pickPayload(json);
  const token = payload && typeof payload === 'object' && 'token' in payload ? (payload as { token?: string }).token : undefined;
  if (!json.success || typeof token !== 'string' || !token) {
    const msg = json.errors?.map((e) => e.message).join('; ') || res.statusText || text.slice(0, 200);
    throw new Error(`addParticipant: ${msg}`);
  }
  const pid =
    payload && typeof payload === 'object' && 'id' in payload ? String((payload as { id?: string }).id || '') : '';
  return { id: pid, token };
}

/** Tries primary preset then fallbacks (wrong preset name often surfaces as "Not Found"). */
export async function rtkAddParticipant(opts: {
  accountId: string;
  appId: string;
  apiToken: string;
  meetingId: string;
  customParticipantId: string;
  presetName: string;
  presetCandidates?: string[];
  name?: string;
  picture?: string | null;
}): Promise<{ id: string; token: string }> {
  const raw = [opts.presetName, ...(opts.presetCandidates ?? [])];
  const seen = new Set<string>();
  const presets: string[] = [];
  for (const p of raw) {
    const t = String(p || '').trim();
    if (t && !seen.has(t)) {
      seen.add(t);
      presets.push(t);
    }
  }
  if (!presets.length) presets.push('default');

  let last: Error | null = null;
  for (const presetName of presets) {
    try {
      return await rtkAddParticipantOnce({ ...opts, presetName });
    } catch (e) {
      last = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw last ?? new Error('addParticipant: failed');
}
