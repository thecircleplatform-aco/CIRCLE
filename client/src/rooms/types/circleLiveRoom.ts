export type CircleLiveCallKind = 'voice' | 'video';

export type CircleActiveLiveCall = {
  roomId: string;
  meetingId: string;
  authToken: string;
  circleId?: string | null;
  hostUserId?: string | null;
  callKind?: CircleLiveCallKind;
};
