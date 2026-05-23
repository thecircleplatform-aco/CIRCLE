import { create } from 'zustand';

export type DmP2pKind = 'audio' | 'video';

export type DmP2pInvitePayload = {
  callId: string;
  chatId: string;
  kind: DmP2pKind;
  callerUserId: string;
  callerDisplayName: string;
  signalingRoomId: string;
};

export type OutgoingRequest = {
  userId: string;
  accessToken: string | null;
  chatId: string;
  peerDisplayName: string;
  peerUserId?: string;
  kind: DmP2pKind;
  /** Invoked after repeated P2P ICE failure — e.g. fall back to RealtimeKit SFU. */
  onP2pFailed?: () => void | Promise<void>;
};

export type DmP2pSocketCallEvent =
  | { type: 'ringing'; callId: string }
  | { type: 'accepted'; callId: string; signalingRoomId?: string }
  | { type: 'declined'; callId: string }
  | { type: 'cancelled'; callId: string }
  | { type: 'timeout'; callId: string }
  | { type: 'remote_ended'; callId: string };

type State = {
  outgoingRequest: OutgoingRequest | null;
  incomingInvite: DmP2pInvitePayload | null;
  callEvent: DmP2pSocketCallEvent | null;
  queueOutgoing: (r: OutgoingRequest) => void;
  setIncomingInvite: (p: DmP2pInvitePayload | null) => void;
  pushCallEvent: (e: DmP2pSocketCallEvent) => void;
  consumeCallEvent: () => void;
};

export const useDmP2pCallStore = create<State>((set) => ({
  outgoingRequest: null,
  incomingInvite: null,
  callEvent: null,
  queueOutgoing: (r) =>
    set((state) => {
      // Guard against double-taps / repeated queue requests while a start-call flow is in progress.
      if (state.outgoingRequest) return state;
      return { ...state, outgoingRequest: r, incomingInvite: null };
    }),
  setIncomingInvite: (p) => set({ incomingInvite: p }),
  pushCallEvent: (e) => set({ callEvent: e }),
  consumeCallEvent: () => set({ callEvent: null }),
}));

export function queueDmP2pOutgoing(r: OutgoingRequest) {
  useDmP2pCallStore.getState().queueOutgoing(r);
}
