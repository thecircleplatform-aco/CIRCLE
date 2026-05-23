import { playChatMessageSendFeedback } from './uiChatMessageFeedback';

/** Short send chime + success haptic (notes + shared with chat send). */
export async function playNoteSendFeedback(): Promise<void> {
  await playChatMessageSendFeedback();
}
