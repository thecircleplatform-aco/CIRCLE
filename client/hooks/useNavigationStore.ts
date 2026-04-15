import { useSyncExternalStore } from 'react';

export type NavTabId = 'drops' | 'explore' | 'chats' | 'rooms' | 'you';

type NavigationState = {
  activeTab: NavTabId;
  badges: {
    roomsLive: boolean;
    youDot: boolean;
  };
};

let state: NavigationState = {
  activeTab: 'drops',
  badges: {
    roomsLive: true,
    youDot: false,
  },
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

export function useNavigationStore() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
