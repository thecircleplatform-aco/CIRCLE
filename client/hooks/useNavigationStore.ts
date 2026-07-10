import { useSyncExternalStore } from 'react';

export type NavTabId = 'drops' | 'explore' | 'chats' | 'mart' | 'rooms' | 'you';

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
  /** Pre-fill DM composer when opening a chat from discover wave, etc. */
  dmComposerPrefill: { peerUserId: string; text: string } | null;
  /** Full-screen You sub-pages (e.g. Crew) — AppShell hides bottom tab bar. */
  shellBottomNavHidden: boolean;
  /** `you` tab: `home` vs nested settings/profile sub-pages (YouTabFooter back target). */
  youSubPageDepth: 'root' | 'subpage';
  /** Increment to open Drops advanced composer (native; web uses `/drops/new`). */
  openDropsNewComposeSeq: number;
  /** Bumped when a Mart mini-circle is installed — Chats list refreshes installed rows. */
  martInstallSeq: number;
  /** Open Explore + circle hub after Studio certificate tap (seq bumps per request). */
  exploreCircleFocusSeq: number;
  exploreCircleFocusSlug: string;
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
  dmComposerPrefill: null,
  shellBottomNavHidden: false,
  youSubPageDepth: 'root',
  openDropsNewComposeSeq: 0,
  martInstallSeq: 0,
  exploreCircleFocusSeq: 0,
  exploreCircleFocusSlug: '',
};

const listeners = new Set<() => void>();

let youSubPageBackHandler: (() => void) | null = null;

/** Tab the user was on before opening You (for top-bar / hardware back). */
let tabBeforeYou: NavTabId = 'chats';

export type YouFooterAction = 'settings' | 'studio' | 'status';

let youFooterActionHandler: ((action: YouFooterAction) => void) | null = null;

/** ProfileScreen registers to handle YouTabFooter “Back” from nested settings pages. */
export function registerYouSubPageBackHandler(handler: (() => void) | null) {
  youSubPageBackHandler = handler;
}

export function invokeYouSubPageBackHandler() {
  youSubPageBackHandler?.();
}

/** ProfileScreen registers footer shortcuts (settings / studio / status). */
export function registerYouFooterActionHandler(handler: ((action: YouFooterAction) => void) | null) {
  youFooterActionHandler = handler;
}

export function invokeYouFooterAction(action: YouFooterAction) {
  youFooterActionHandler?.(action);
}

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
  if (tab === 'you' && state.activeTab !== 'you') {
    tabBeforeYou = state.activeTab;
  }
  state = { ...state, activeTab: tab };
  emit();
}

export function getTabBeforeYou(): NavTabId {
  return tabBeforeYou;
}

export function setShellBottomNavHidden(hidden: boolean) {
  if (state.shellBottomNavHidden === hidden) return;
  state = { ...state, shellBottomNavHidden: hidden };
  emit();
}

export function setYouSubPageDepth(depth: 'root' | 'subpage') {
  if (state.youSubPageDepth === depth) return;
  state = { ...state, youSubPageDepth: depth };
  emit();
}

export function requestOpenDropsNewCompose() {
  state = {
    ...state,
    activeTab: 'drops',
    openDropsNewComposeSeq: state.openDropsNewComposeSeq + 1,
  };
  emit();
}

/** Call after Mart install/uninstall so Chats → Personal shows updated mini-circles. */
export function notifyMartInstallChanged() {
  state = { ...state, martInstallSeq: state.martInstallSeq + 1 };
  emit();
}

/** Leave Mart/Studio and open this public circle on the Explore tab. */
export function focusExploreCircle(slug: string) {
  const safe = String(slug || '').trim();
  if (!safe) return;
  state = {
    ...state,
    activeTab: 'explore',
    exploreCircleFocusSlug: safe,
    exploreCircleFocusSeq: state.exploreCircleFocusSeq + 1,
  };
  emit();
}

export function clearExploreCircleFocus() {
  if (!state.exploreCircleFocusSlug && state.exploreCircleFocusSeq === 0) return;
  state = { ...state, exploreCircleFocusSlug: '', exploreCircleFocusSeq: 0 };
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
    activeTab: 'chats',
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

export function setDmComposerPrefill(peerUserId: string, text: string) {
  const id = String(peerUserId || '').trim();
  const t = String(text || '').trim();
  if (!id || !t) return;
  state = { ...state, dmComposerPrefill: { peerUserId: id, text: t.slice(0, 4000) } };
  emit();
}

/** Returns prefill for this peer and clears it (one-shot). */
export function consumeDmComposerPrefill(peerUserId: string): string | null {
  const id = String(peerUserId || '').trim();
  const cur = state.dmComposerPrefill;
  if (!cur || cur.peerUserId !== id) return null;
  state = { ...state, dmComposerPrefill: null };
  emit();
  return cur.text;
}

export function useNavigationStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Read current navigation slice outside React (e.g. web URL sync in App.js). */
export function getNavigationState(): NavigationState {
  return state;
}
