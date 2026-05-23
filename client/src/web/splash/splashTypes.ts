export type SplashState =
  | 'cold'
  | 'reconnecting'
  | 'offline'
  | 'auth'
  | 'updating'
  | 'syncing';

export const SPLASH_MESSAGES: Record<SplashState, string[]> = {
  cold: ['Connecting your Circle...', 'Preparing conversations...', 'Waking up your world...'],
  reconnecting: ['Reconnecting to Circle...', 'Restoring your session...', 'Finding your people...'],
  offline: ['You are offline', 'Circle works offline — syncing when back', 'Messages saved locally'],
  auth: ['Restoring your session...', 'Securing your account...', 'Almost there...'],
  updating: ['Updating your Circle...', 'Downloading improvements...', 'A smoother experience is coming...'],
  syncing: ['Syncing your world...', 'Refreshing conversations...', 'Catching up with Circle...'],
};

export function pickSplashMessage(state: SplashState, tick: number): string {
  const list = SPLASH_MESSAGES[state];
  return list[tick % list.length] ?? list[0];
}
