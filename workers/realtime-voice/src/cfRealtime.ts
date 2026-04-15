const CF_API = 'https://api.cloudflare.com/client/v4';

type CfEnvelope<T> = { success: boolean; errors?: { message: string }[]; result?: T; data?: T };

function pickPayload<T>(json: CfEnvelope<T>): T | undefined {
  return json.result ?? json.data;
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
  const body: Record<string, unknown> = {};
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
  if (!json.success || !payload?.id) {
    const msg = json.errors?.map((e) => e.message).join('; ') || res.statusText;
    throw new Error(`createMeeting: ${msg}`);
  }
  return { id: payload.id };
}

export async function rtkAddParticipant(opts: {
  accountId: string;
  appId: string;
  apiToken: string;
  meetingId: string;
  customParticipantId: string;
  presetName: string;
  name?: string;
  picture?: string | null;
}): Promise<{ id: string; token: string }> {
  const url = `${CF_API}/accounts/${opts.accountId}/realtime/kit/${opts.appId}/meetings/${opts.meetingId}/participants`;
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
  const json = (await res.json()) as CfEnvelope<{ id: string; token: string }>;
  const payload = pickPayload(json);
  if (!json.success || !payload?.token) {
    const msg = json.errors?.map((e) => e.message).join('; ') || res.statusText;
    throw new Error(`addParticipant: ${msg}`);
  }
  return { id: payload.id, token: payload.token };
}
