import { useSyncExternalStore } from 'react';

export type NavTabId = 'drops' | 'explore' | 'chats' | 'rooms' | 'you';

export type IncomingDmVoiceInvite = {
  meetingId: string;
  callerUserId: string;
  callerDisplayName: string;
};

type NavigationState = {
  activeTab: NavTabId;
  badges: {
    roomsLive: boolean;
    youDot: boolean;
  };
  /** When true, Rooms is showing RealtimeKit voice/video — AppShell hides tab chrome for immersion. */
  immersiveVoiceCall: boolean;
  /** Profile “Voice” → true 1:1 RealtimeKit meeting; Rooms tab consumes when active. */
  dmDirectCallSeq: number;
  dmDirectCallPeerUserId: string;
  dmDirectCallPeerName: string;
  /** Callee: join this meeting when Rooms tab handles the next seq tick. */
  dmCalleeJoinSeq: number;
  dmCalleeJoinMeetingId: string;
  incomingDmVoiceInvite: IncomingDmVoiceInvite | null;
};

let state: NavigationState = {
  activeTab: 'chats',
  badges: {
    roomsLive: true,
    youDot: false,
  },
  immersiveVoiceCall: false,
  dmDirectCallSeq: 0,
  dmDirectCallPeerUserId: '',
  dmDirectCallPeerName: '',
  dmCalleeJoinSeq: 0,
  dmCalleeJoinMeetingId: '',
  incomingDmVoiceInvite: null,
};

const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function getSnapshot() {
  return state;
}

export function setActiveTab(tab: NavTabId) {
  if (state.activeTab === tab) return;
  state = { ...state, activeTab: tab };
  emit();
}

export function setBadges(next: Partial<NavigationState['badges']>) {
  state = {
    ...state,
    badges: { ...state.badges, ...next },
  };
  emit();
}

export function setImmersiveVoiceCall(on: boolean) {
  if (state.immersiveVoiceCall === on) return;
  state = { ...state, immersiveVoiceCall: on };
  emit();
}

/** Start a 1:1 Cloudflare RealtimeKit call to `peerUserId` (worker + ring). */
export function requestDmDirectVoiceCall(ctx: { peerUserId: string; displayName: string }) {
  const id = String(ctx.peerUserId || '').trim();
  const name = String(ctx.displayName || 'Circle member').trim().slice(0, 80) || 'Circle member';
  if (!id) return;
  state = {
    ...state,
    dmDirectCallSeq: state.dmDirectCallSeq + 1,
    dmDirectCallPeerUserId: id,
    dmDirectCallPeerName: name,
  };
  emit();
}

/** Switch to Rooms and start outbound RealtimeKit 1:1 in one update (profile Voice button). */
export function goToRoomsAndRequestDmDirectVoice(ctx: { peerUserId: string; displayName: string }) {
  const id = String(ctx.peerUserId || '').trim();
  const name = String(ctx.displayName || 'Circle member').trim().slice(0, 80) || 'Circle member';
  if (!id) return;
  state = {
    ...state,
    activeTab: 'rooms',
    dmDirectCallSeq: state.dmDirectCallSeq + 1,
    dmDirectCallPeerUserId: id,
    dmDirectCallPeerName: name,
  };
  emit();
}

export function requestDmCalleeJoinMeeting(meetingId: string) {
  const mid = String(meetingId || '').trim();
  if (!mid) return;
  state = {
    ...state,
    dmCalleeJoinSeq: state.dmCalleeJoinSeq + 1,
    dmCalleeJoinMeetingId: mid,
  };
  emit();
}

export function setIncomingDmVoiceInvite(inv: IncomingDmVoiceInvite | null) {
  state = { ...state, incomingDmVoiceInvite: inv };
  emit();
}

export function clearIncomingDmVoiceInvite() {
  setIncomingDmVoiceInvite(null);
}

export function useNavigationStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Read current navigation slice outside React (e.g. web URL sync in App.js). */
export function getNavigationState(): NavigationState {
  return state;
}
