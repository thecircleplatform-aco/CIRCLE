import {
  SECURE_NOTIFICATION_TITLE,
  type SecureChatEntry,
  type SecureNotificationMode,
} from './types';

export type PushPreviewInput = {
  title: string;
  body: string;
  senderName?: string;
};

export function sanitizePushPreview(
  input: PushPreviewInput,
  mode: SecureNotificationMode
): PushPreviewInput {
  switch (mode) {
    case 'default':
      return input;
    case 'hidden_preview':
      return {
        title: SECURE_NOTIFICATION_TITLE,
        body: 'You have a new protected message',
        senderName: undefined,
      };
    case 'hidden_sender':
      return {
        title: SECURE_NOTIFICATION_TITLE,
        body: input.body ? 'New message' : 'You have a new message',
        senderName: undefined,
      };
    case 'silent':
      return {
        title: '',
        body: '',
        senderName: undefined,
      };
    case 'secure_only':
      return {
        title: SECURE_NOTIFICATION_TITLE,
        body: 'Tap to open your secure conversation',
        senderName: undefined,
      };
    default:
      return input;
  }
}

export function effectiveNotificationMode(
  entry: SecureChatEntry | undefined,
  globalDefault: SecureNotificationMode
): SecureNotificationMode {
  if (!entry?.enabled) return 'default';
  return entry.notificationMode ?? globalDefault;
}
