export type ReplyMessageKind =
  | 'text'
  | 'image'
  | 'image_pending'
  | 'voice'
  | 'video'
  | 'video_pending'
  | 'sticker'
  | 'file';

/** Persisted / socket payload: quoted message shown inside a bubble */
export type MessageReplyTo = {
  messageId: string;
  senderId?: string;
  /** From `users.display_name` when available */
  senderDisplayName?: string;
  kind: 'text' | 'image' | 'voice' | 'video';
  previewText: string;
  previewImageUri?: string;
  voiceDurationLabel?: string;
  /** Video length label, e.g. `0:45` */
  videoDurationLabel?: string;
};

/** Composer + API reply context */
export type ReplyTarget = {
  messageId: string;
  senderName: string;
  /** Same chat as `senderName` when known from server (`users.display_name`) */
  senderDisplayName?: string;
  /** Original message author (for “You” vs id when building server payload / optimistic UI) */
  senderId?: string;
  kind: ReplyMessageKind;
  /** Secondary line in preview (snippet or type label, e.g. “Photo”, truncated text) */
  previewText: string;
  /** HTTPS / file URI for a small strip thumbnail (image replies) */
  previewImageUri?: string;
  /** Voice duration label, e.g. `0:12` */
  voiceDurationLabel?: string;
  /** Video duration label when quoting a video */
  videoDurationLabel?: string;
};
