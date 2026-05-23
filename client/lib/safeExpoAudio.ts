import { Audio } from './expoAv';
import { InteractionManager, Platform } from 'react-native';

type Sound = InstanceType<typeof Audio.Sound>;

type VideoRefLike = {
  stopAsync?: () => Promise<unknown>;
  unloadAsync?: () => Promise<unknown>;
} | null;

const registry = new Set<Sound>();
let releaseChain: Promise<void> = Promise.resolve();

function runOnMainThread(task: () => void | Promise<void>): Promise<void> {
  if (Platform.OS === 'web') {
    return Promise.resolve(task());
  }
  return new Promise((resolve) => {
    InteractionManager.runAfterInteractions(() => {
      requestAnimationFrame(() => {
        void Promise.resolve(task()).finally(resolve);
      });
    });
  });
}

export function registerExpoSound(sound: Sound): void {
  registry.add(sound);
}

export function unregisterExpoSound(sound: Sound): void {
  registry.delete(sound);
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
  });
}

/** App foreground — keep AV enabled for mic + playback. */
export async function restoreExpoAvAfterForeground(): Promise<void> {
  return ensureExpoAvEnabled();
}

export async function safeStopExpoVideo(video: VideoRefLike): Promise<void> {
  if (!video || Platform.OS === 'web') return;
  await runOnMainThread(async () => {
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
  });
}
