import { humanizeCircleFetchError } from './circleNetworkError';
import { VoiceWorkerError } from './voiceWorkerError';

export type VoiceErrorAction = 'retry' | 'start_new_room' | 'sign_in' | null;

export type MappedVoiceError = {
  message: string;
  code: string | null;
  action: VoiceErrorAction;
};

const ERROR_CODE_RE = /\b(room_full|meeting_not_found|active_meeting_not_found|unauthorized|forbidden|meetingId_or_circleId_required|peerUserId_required|cannot_call_self)\b/i;

function extractErrorCode(e: unknown): string | null {
  if (e instanceof VoiceWorkerError) return e.code.toLowerCase();
  if (e && typeof e === 'object' && 'code' in e && typeof (e as { code: unknown }).code === 'string') {
    return String((e as { code: string }).code).toLowerCase();
  }
  const m = e instanceof Error ? e.message : String(e);
  const fromJson = m.match(/"error"\s*:\s*"([^"]+)"/i);
  if (fromJson?.[1]) return fromJson[1].toLowerCase();
  const hit = m.match(ERROR_CODE_RE);
  return hit?.[1]?.toLowerCase() ?? null;
}

/**
 * Maps RealtimeKit worker / voice API errors to localized UI copy.
 */
export function mapVoiceError(e: unknown, t: (key: string) => string): MappedVoiceError {
  const code = extractErrorCode(e);
  switch (code) {
    case 'room_full':
      return { message: t('voice.errors.roomFull'), code, action: 'start_new_room' };
    case 'meeting_not_found':
    case 'active_meeting_not_found':
      return { message: t('voice.errors.meetingNotFound'), code, action: 'retry' };
    case 'unauthorized':
      return { message: t('voice.errors.unauthorized'), code, action: 'sign_in' };
    case 'forbidden':
      return { message: t('voice.errors.forbidden'), code, action: null };
    case 'meetingid_or_circleid_required':
      return { message: t('voice.errors.badRequest'), code, action: null };
    case 'peeruserid_required':
    case 'cannot_call_self':
      return { message: t('voice.errors.callFailed'), code, action: null };
    default:
      return {
        message: humanizeCircleFetchError(e, t),
        code,
        action: 'retry',
      };
  }
}

export function formatVoiceErrorForUi(e: unknown, t: (key: string) => string): string {
  return mapVoiceError(e, t).message;
}
