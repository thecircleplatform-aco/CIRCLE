/**
 * Public chats feature API — import from here, not from internal paths.
 */
export { default as ChatThreadScreen } from './screens/ChatThreadScreen';
export type { ChatScreenProps } from './screens/ChatThreadScreen';

export { default as ChatsListScreen } from './screens/ChatsScreen';

export { useChatThreadSocket } from './hooks/useChatThreadSocket';
export { useChatThreadMessages } from './hooks/useChatThreadMessages';
export { useChatSend } from './hooks/useChatSend';

export {
  mergeServerMessage,
  mergeFetchedSnapshotIntoMessages,
  isPendingChatMessage,
  messageSupportsLocalReaction,
  canDeleteForEveryone,
  outgoingReceiptStatus,
  dmReceiptColorForOutgoing,
  isServerMessage,
  buildImageViewerState,
  stickerPrimaryUrlFromImageMessage,
  parseGhostPollCommand,
  formatMemberCount,
} from './utils/chatMessageMerge';
export type { ImageViewerOpen, OutgoingReceiptStatus } from './utils/chatMessageMerge';
export { bubbleGroupContextForMessage } from './utils/bubbleGroupContext';
export type { BubbleGroupContext } from './utils/bubbleGroupContext';
