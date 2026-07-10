/**
 * Chats REST API — re-exports legacy client until handlers move here incrementally.
 */
export {
  coerceDeletedTombstone,
  createPoll,
  deleteMessage,
  fetchMessages,
  patchVoiceMessageTranscript,
  postEddieCoach,
  postMessage,
  setGhostMessagePublic,
  votePoll,
  type ChatListMessage,
  type PendingImageMessage,
  type PendingVideoMessage,
  type PendingVoiceMessage,
  type ServerMessage,
  messageUsesStickerImageLayout,
} from '@/lib/circleMessagesApi';
