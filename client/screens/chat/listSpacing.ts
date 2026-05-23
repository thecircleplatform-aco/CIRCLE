import { CHAT_MSG_GAP_NEW_BLOCK, CHAT_MSG_GAP_SAME_SENDER } from './chatLayoutConstants';

/** Vertical gap above a message row based on sender grouping. */
export function chatListSpacingTop(hasPrevious: boolean, sameSenderAsPrevious: boolean): number {
  if (!hasPrevious) return 0;
  return sameSenderAsPrevious ? CHAT_MSG_GAP_SAME_SENDER : CHAT_MSG_GAP_NEW_BLOCK;
}
