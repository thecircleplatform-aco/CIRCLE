export type VoiceRoomMode = 'voice' | 'video';

export type VoiceRoomComponentProps = {
  authToken: string;
  meetingId: string;
  /** Socket.IO `/voice` room for live text chat (circle voice row id or `rtv:${meetingId}` for ephemeral calls). */
  signalingRoomId: string;
  /** When set, invite links include this circle id so recipients can join if the meeting id rotates. */
  circleId?: string | null;
  /** Shorter labels for invite actions (English default). */
  inviteLocaleZh?: boolean;
  /** Circle profile image when camera is off and RealtimeKit `self.picture` is empty. */
  selfProfileImageUrl?: string | null;
  /** Signed-in Circle `users.id` of local participant (used for host capabilities). */
  selfUserId?: string | null;
  /** Circle `users.id` for the voice room host — default spotlight participant (RealtimeKit presets may omit `isHost`). */
  hostUserId?: string | null;
  /**
   * `'voice'` (default) → audio-only experience. The camera toggle is hidden, remote video tracks are not
   * rendered, and the meeting client starts with `video: false`. `'video'` enables the full camera + mic UI.
   */
  mode?: VoiceRoomMode;
  onLeave: () => void;
};
