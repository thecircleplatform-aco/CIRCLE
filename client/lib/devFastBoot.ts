import { Platform } from 'react-native';

/** Dev builds: skip heavy web boot (splash, SW, update checks) for fastest local iteration. */
export const devFastWebBoot =
  typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS === 'web';

/** Dev builds on device/simulator: skip Lottie boot overlay and shorten native splash. */
export const devFastNativeBoot =
  typeof __DEV__ !== 'undefined' && __DEV__ && Platform.OS !== 'web';

/** Native release: branded handoff overlay; dev skips for faster iteration. */
export const fastNativeBoot = devFastNativeBoot;

/** Web: skip artificial “syncing” splash delay after init. */
export const fastWebBoot = Platform.OS === 'web';

export const devFastBoot = devFastWebBoot || devFastNativeBoot;
