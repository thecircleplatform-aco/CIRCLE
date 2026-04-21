import type { ParsedChatRoute } from './chatRoute';

type OpenListener = (route: ParsedChatRoute) => void;

let openListener: OpenListener | null = null;

/** Wired from `App.js` so push taps can open the correct chat. */
export function setChatOpenFromPushListener(fn: OpenListener | null) {
  openListener = fn;
}

export function emitChatOpenFromPush(route: ParsedChatRoute) {
  openListener?.(route);
}
