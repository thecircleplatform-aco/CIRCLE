import { Audio } from './expoAv';
import { InteractionManager, Platform } from 'react-native';

type Sound = InstanceType<typeof Audio.Sound>;

type VideoRefLike = {
  stopAsync?: () => Promise<unknown>;
  unloadAsync?: () => Promise<unknown>;
} | null;

const registry = new Set<Sound>();
const videoRegistry = new Set<NonNullable<VideoRefLike>>();
let releaseChain: Promise<void> = Promise.resolve();
let devReloadPatched = false;

function runOnMainThread(task: () => void | Promise<void>, urgent = false): Promise<void> {
  if (Platform.OS === 'web') {
    return Promise.resolve(task());
  }
  return new Promise((resolve) => {
    const finish = () => void Promise.resolve(task()).finally(resolve);
    if (urgent) {
      requestAnimationFrame(finish);
      return;
    }
    InteractionManager.runAfterInteractions(() => {
      requestAnimationFrame(finish);
    });
  });
}

export function registerExpoSound(sound: Sound): void {
  registry.add(sound);
}

export function unregisterExpoSound(sound: Sound): void {
  registry.delete(sound);
}

export function registerExpoVideo(video: NonNullable<VideoRefLike>): void {
  videoRegistry.add(video);
}

export function unregisterExpoVideo(video: NonNullable<VideoRefLike>): void {
  videoRegistry.delete(video);
}

async function unloadSoundOnMain(sound: Sound): Promise<void> {
  try {
    const status = await sound.getStatusAsync();
    if (!status.isLoaded) return;
    try {
      await sound.stopAsync();
    } catch {
      /* ignore */
    }
    await sound.unloadAsync();
  } catch {
    /* ignore */
  }
}

async function unloadVideoOnMain(video: NonNullable<VideoRefLike>): Promise<void> {
  try {
    await video.stopAsync?.();
  } catch {
    /* ignore */
  }
  try {
    await video.unloadAsync?.();
  } catch {
    /* ignore */
  }
}

/** Re-enable expo-av after a prior disable (recording, playback, etc.). */
export async function ensureExpoAvEnabled(): Promise<void> {
  if (Platform.OS === 'web') return;
  await runOnMainThread(async () => {
    try {
      await Audio.setIsEnabledAsync(true);
    } catch {
      /* ignore */
    }
  });
}

/** Stop + unload on the main thread (avoids ExoPlayer "wrong thread" on Android). */
export async function safeUnloadExpoSound(sound: Sound | null | undefined): Promise<void> {
  if (!sound) return;
  unregisterExpoSound(sound);
  if (Platform.OS === 'web') {
    try {
      await sound.unloadAsync();
    } catch {
      /* ignore */
    }
    return;
  }
  await runOnMainThread(async () => {
    await unloadSoundOnMain(sound);
  });
}

/** Release every tracked sound (leaving chat — does not disable the AV module). */
export function releaseAllExpoSounds(): Promise<void> {
  if (Platform.OS === 'web') {
    registry.clear();
    return Promise.resolve();
  }
  releaseChain = releaseChain.then(async () => {
    const batch = [...registry];
    registry.clear();
    for (const sound of batch) {
      await safeUnloadExpoSound(sound);
    }
    const videos = [...videoRegistry];
    videoRegistry.clear();
    for (const video of videos) {
      await safeStopExpoVideo(video);
    }
  });
  return releaseChain;
}

/**
 * App backgrounded: unload chat sounds on the main thread only.
 * Do NOT call setIsEnabledAsync(false) — that breaks voice recording when the OS
 * briefly goes inactive (permission sheet, overlays) or after returning to the app.
 */
export async function prepareExpoAvForBackground(): Promise<void> {
  if (Platform.OS === 'web') return;
  await runOnMainThread(async () => {
    const batch = [...registry];
    registry.clear();
    for (const sound of batch) {
      await unloadSoundOnMain(sound);
    }
    const videos = [...videoRegistry];
    videoRegistry.clear();
    for (const video of videos) {
      await unloadVideoOnMain(video);
    }
  });
}

/** App foreground — keep AV enabled for mic + playback. */
export async function restoreExpoAvAfterForeground(): Promise<void> {
  return ensureExpoAvEnabled();
}

/**
 * Tear down expo-av on the UI thread before reload / host destroy.
 * Prevents ExoPlayer "Player is accessed on the wrong thread" on Android dev reload.
 */
export async function shutdownExpoAvBeforeHostDestroy(): Promise<void> {
  if (Platform.OS === 'web') return;
  await runOnMainThread(async () => {
    try {
      await Audio.setIsEnabledAsync(false);
    } catch {
      /* ignore */
    }
    const batch = [...registry];
    registry.clear();
    for (const sound of batch) {
      await unloadSoundOnMain(sound);
    }
    const videos = [...videoRegistry];
    videoRegistry.clear();
    for (const video of videos) {
      await unloadVideoOnMain(video);
    }
  }, true);
}

/**
 * Dev reload (Metro / DevSettings) must unload native players on the main thread first.
 * RELOAD broadcasts still race — pair with lazy chat video mounting in VideoMessageBubble.
 */
export function patchDevReloadForExpoAv(): void {
  if (devReloadPatched || Platform.OS === 'web' || !__DEV__) return;
  devReloadPatched = true;
  try {
    const { NativeModules } = require('react-native') as typeof import('react-native');
    const DS = NativeModules.DevSettings as
      | { reload?: (...args: unknown[]) => void; reloadWithReason?: (reason?: string) => void }
      | undefined;
    if (!DS) return;

    const delayThen = (fn: () => void) => {
      void shutdownExpoAvBeforeHostDestroy()
        .then(() => new Promise((r) => setTimeout(r, 120)))
        .then(fn)
        .catch(fn);
    };

    if (typeof DS.reload === 'function') {
      const nativeReload = DS.reload.bind(DS);
      DS.reload = (...args: unknown[]) => delayThen(() => nativeReload(...args));
    }
    if (typeof DS.reloadWithReason === 'function') {
      const nativeReloadWithReason = DS.reloadWithReason.bind(DS);
      DS.reloadWithReason = (reason?: string) =>
        delayThen(() => nativeReloadWithReason(reason));
    }
  } catch {
    /* optional in release */
  }
}

export async function safeStopExpoVideo(video: VideoRefLike): Promise<void> {
  if (!video || Platform.OS === 'web') return;
  unregisterExpoVideo(video);
  await runOnMainThread(async () => {
    await unloadVideoOnMain(video);
  });
}
