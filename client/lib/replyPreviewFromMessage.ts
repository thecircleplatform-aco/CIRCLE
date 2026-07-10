import { parseAgentChartPayload } from './agentMessagePayload';
import { EDDIE_AGENT_DISPLAY_NAME } from './eddieBrand';
import type { ChatListMessage } from './circleMessagesApi';
import { mediaCaptionText } from './mediaMessageCaption';
import type { MessageReplyTo, ReplyMessageKind, ReplyTarget } from './replyTypes';

const GHOST_AGENT_ID = 'ghost-agent';
const EDDIE_AGENT_ID = 'eddie-agent';

/** Bubble header / image viewer: prefers `senderDisplayName`, then “You”, then id. */
export function chatMessageAuthorLabel(
  msg: ChatListMessage,
  currentUserId: string | null
): string {
  return senderLabel(msg, currentUserId);
}

function senderLabel(msg: ChatListMessage, currentUserId: string | null): string {
  if (msg.kind === 'image_pending' || msg.kind === 'video_pending') return 'You';
  const sid = 'senderId' in msg ? msg.senderId : undefined;
  if (sid && currentUserId && sid === currentUserId) return 'You';
  if (
    'senderKind' in msg &&
    typeof (msg as { senderKind?: string }).senderKind === 'string' &&
    (msg as { senderKind?: string }).senderKind === 'support'
  ) {
    return 'Support';
  }
  if (sid === GHOST_AGENT_ID) return 'Ghost';
  if (sid === EDDIE_AGENT_ID) return EDDIE_AGENT_DISPLAY_NAME;
  const dn =
    'senderDisplayName' in msg &&
    typeof (msg as { senderDisplayName?: string }).senderDisplayName === 'string'
      ? String((msg as { senderDisplayName?: string }).senderDisplayName).trim()
      : '';
  if (dn.length > 0) {
    if (/^eddie$/i.test(dn)) return EDDIE_AGENT_DISPLAY_NAME;
    return dn.length > 24 ? `${dn.slice(0, 23)}…` : dn;
  }
  if (typeof sid === 'string' && sid.length > 0) {
    return sid.length > 14 ? `${sid.slice(0, 12)}…` : sid;
  }
  return 'Member';
}

function truncate(s: string, max: number): string {
  const t = s.replace(/\s+/g, ' ').trim();
  if (t.length <= max) return t;
  return `${t.slice(0, max - 1)}…`;
}

function formatVoiceDuration(durationMs: number): string {
  const sec = Math.max(0, Math.round(durationMs / 1000));
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

function replyMessageSenderId(
  msg: ChatListMessage,
  currentUserId: string | null
): string | undefined {
  if (msg.kind === 'image_pending' || msg.kind === 'video_pending') return currentUserId ?? undefined;
  if ('senderId' in msg && typeof msg.senderId === 'string') return msg.senderId;
  return undefined;
}

function serverSenderDisplay(msg: ChatListMessage): string | undefined {
  if (msg.kind === 'image_pending' || msg.kind === 'video_pending') return undefined;
  const m = msg as { senderDisplayName?: string };
  const v = m.senderDisplayName;
  if (typeof v !== 'string') return undefined;
  const t = v.trim();
  return t.length > 0 ? t : undefined;
}

/** Display name for the author of the quoted message (bubble + composer). */
export function replyAuthorLabel(reply: MessageReplyTo, currentUserId: string | null): string {
  if (reply.senderId && currentUserId && reply.senderId === currentUserId) return 'You';
  if (reply.senderId === GHOST_AGENT_ID) return 'Ghost';
  if (reply.senderId === EDDIE_AGENT_ID) return EDDIE_AGENT_DISPLAY_NAME;
  const dn =
    typeof reply.senderDisplayName === 'string' ? reply.senderDisplayName.trim() : '';
  if (dn.length > 0) {
    if (/^eddie$/i.test(dn)) return EDDIE_AGENT_DISPLAY_NAME;
    return dn.length > 24 ? `${dn.slice(0, 23)}…` : dn;
  }
  if (typeof reply.senderId === 'string' && reply.senderId.length > 0) {
    return reply.senderId.length > 14 ? `${reply.senderId.slice(0, 12)}…` : reply.senderId;
  }
  return 'Member';
}

/** Wire-format snapshot for optimistic rows or server parity. */
export function replySnapshotFromTarget(t: ReplyTarget): MessageReplyTo {
  const kind: MessageReplyTo['kind'] =
    t.kind === 'image' || t.kind === 'image_pending'
      ? 'image'
      : t.kind === 'voice'
        ? 'voice'
        : t.kind === 'video' || t.kind === 'video_pending'
          ? 'video'
          : 'text';
  const snapName = (t.senderDisplayName ?? t.senderName).trim();
  return {
    messageId: t.messageId,
    senderId: t.senderId,
    kind,
    previewText: t.previewText,
    ...(snapName && snapName !== 'Member' ? { senderDisplayName: snapName } : {}),
    ...(t.previewImageUri ? { previewImageUri: t.previewImageUri } : {}),
    ...(t.voiceDurationLabel ? { voiceDurationLabel: t.voiceDurationLabel } : {}),
    ...(t.videoDurationLabel ? { videoDurationLabel: t.videoDurationLabel } : {}),
  };
}

export function buildReplyTargetFromMessage(
  msg: ChatListMessage,
  currentUserId: string | null
): ReplyTarget {
  const senderName = senderLabel(msg, currentUserId);
  const senderId = replyMessageSenderId(msg, currentUserId);
  const messageId = msg.id;
  const sd = serverSenderDisplay(msg);
  const nameFields = sd ? { senderDisplayName: sd } : {};

  if (msg.kind === 'image_pending') {
    const uploading = msg.uploadStatus === 'uploading';
    return {
      messageId,
      senderName,
      senderId,
      ...nameFields,
      kind: 'image_pending',
      previewText: uploading ? 'Sending photo…' : 'Photo',
      previewImageUri: msg.localPreviewUri,
    };
  }
  if (msg.kind === 'image') {
    const thumb = msg.thumbnailUrl || msg.mediaUrl;
    const caption = mediaCaptionText(msg);
    return {
      messageId,
      senderName,
      senderId,
      ...nameFields,
      kind: 'image',
      previewText: caption || 'Photo',
      previewImageUri: thumb,
    };
  }
  if (msg.kind === 'video_pending') {
    const uploading = msg.uploadStatus === 'uploading';
    const label = formatVoiceDuration(msg.durationMs ?? 0);
    return {
      messageId,
      senderName,
      senderId,
      ...nameFields,
      kind: 'video_pending',
      previewText: uploading ? 'Sending video…' : 'Video',
      previewImageUri: msg.localPreviewUri,
      videoDurationLabel: label !== '0:00' ? label : undefined,
    };
  }
  if (msg.kind === 'video') {
    const label = formatVoiceDuration(msg.durationMs ?? 0);
    const caption = mediaCaptionText(msg);
    return {
      messageId,
      senderName,
      senderId,
      ...nameFields,
      kind: 'video',
      previewText: caption || 'Video',
      previewImageUri: msg.mediaUrl,
      videoDurationLabel: label !== '0:00' ? label : undefined,
    };
  }
  if (msg.kind === 'voice') {
    const label = formatVoiceDuration(msg.durationMs ?? 0);
    return {
      messageId,
      senderName,
      senderId,
      ...nameFields,
      kind: 'voice',
      previewText: 'Voice message',
      voiceDurationLabel: label,
    };
  }
  if (msg.kind === 'deleted') {
    return {
      messageId,
      senderName,
      senderId,
      ...nameFields,
      kind: 'text',
      previewText: 'This message was deleted',
    };
  }

  const text = 'text' in msg && typeof msg.text === 'string' ? msg.text : '';
  const agentSid = 'senderId' in msg && typeof msg.senderId === 'string' ? msg.senderId : '';
  const isAgentText =
    msg.kind === 'text' && (agentSid === GHOST_AGENT_ID || agentSid === EDDIE_AGENT_ID);
  const previewSource =
    isAgentText && text ? parseAgentChartPayload(text).plainText || text : text;
  const kind: ReplyMessageKind = 'text';
  return {
    messageId,
    senderName,
    senderId,
    ...nameFields,
    kind,
    previewText: previewSource ? truncate(previewSource, 120) : 'Message',
  };
}
