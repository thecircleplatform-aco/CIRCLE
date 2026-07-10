import { Platform } from 'react-native';

import { VIDEO_PICK_MAX_DURATION_SEC, videoExtFromMime, type PickedVideo } from './videoSend';

export const COMPOSER_VIDEO_MAX_MS = VIDEO_PICK_MAX_DURATION_SEC * 1000;

export type ComposerVideoBlurSpot = {
  /** 0–1 relative to preview width */
  x: number;
  /** 0–1 relative to preview height */
  y: number;
  /** 0–1 relative to preview width */
  r: number;
};

export type ComposerVideoEditState = {
  trimStartMs: number;
  trimEndMs: number;
  muteAudio: boolean;
  blurSpots: ComposerVideoBlurSpot[];
};

type TrimResult = {
  success: boolean;
  outputPath: string;
  duration: number;
};

type VideoTrimModule = {
  default?: {
    onFinishTrimming?: (cb: (payload: TrimResult) => void) => void;
    onCancel?: (cb: () => void) => void;
    onError?: (cb: (e: { message?: string }) => void) => void;
    showEditor?: (uri: string, opts: Record<string, unknown>) => void;
  };
  isValidFile?: (uri: string) => Promise<{ isValid: boolean; duration: number }>;
  showEditor?: (uri: string, opts: Record<string, unknown>) => void;
  trim?: (
    uri: string,
    opts: Record<string, unknown>
  ) => Promise<TrimResult & { success: boolean }>;
};

function loadVideoTrim(): VideoTrimModule | null {
  if (Platform.OS === 'web') return null;
  try {
    // Lazy require — dev client without native rebuild must not crash at import time.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    return require('react-native-video-trim') as VideoTrimModule;
  } catch {
    return null;
  }
}

function editorDefaults(picked: PickedVideo) {
  return {
    maxDuration: COMPOSER_VIDEO_MAX_MS,
    minDuration: 1000,
    saveToPhoto: false,
    openShareSheetOnFinish: false,
    openDocumentsOnFinish: false,
    closeWhenFinish: true,
    enableEditTools: true,
    enablePreciseTrimming: true,
    enableHapticFeedback: true,
    headerText: 'Edit video',
    type: 'video',
    outputExt: picked.ext || 'mp4',
    removeAfterSavedToPhoto: true,
    removeAfterFailedToSavePhoto: true,
    autoplay: true,
    enableCancelDialog: true,
    enableSaveDialog: false,
    trimmingText: 'Processing video…',
    theme: 'dark',
    cancelButtonText: 'Cancel',
    saveButtonText: 'Done',
    alertOnFailToLoad: true,
    alertOnFailTitle: 'Video',
    alertOnFailMessage: 'Could not open this clip for editing.',
    alertOnFailCloseText: 'OK',
  };
}

export function initialVideoEditState(durationMs: number): ComposerVideoEditState {
  const total = Math.max(0, durationMs);
  const end = total > COMPOSER_VIDEO_MAX_MS ? COMPOSER_VIDEO_MAX_MS : total || COMPOSER_VIDEO_MAX_MS;
  return {
    trimStartMs: 0,
    trimEndMs: Math.max(1000, end),
    muteAudio: false,
    blurSpots: [],
  };
}

export function pickedVideoFromTrimResult(base: PickedVideo, result: TrimResult): PickedVideo {
  const uri = result.outputPath.startsWith('file://')
    ? result.outputPath
    : `file://${result.outputPath}`;
  return {
    ...base,
    uri,
    durationMs: Math.max(0, Math.round(result.duration)),
    mimeType: base.mimeType || 'video/mp4',
    ext: base.ext || videoExtFromMime(base.mimeType),
  };
}

async function resolveDurationMs(picked: PickedVideo): Promise<number> {
  if (Platform.OS === 'web') return picked.durationMs;
  const mod = loadVideoTrim();
  if (!mod?.isValidFile) return picked.durationMs;
  try {
    const meta = await mod.isValidFile(picked.uri);
    if (meta.isValid && meta.duration > 0) return meta.duration;
  } catch {
    /* use picked */
  }
  return picked.durationMs;
}

/** Headless trim — first 60s or custom range. Falls back to metadata-only when native trim is unavailable. */
export async function exportComposerVideoTrim(
  picked: PickedVideo,
  state: ComposerVideoEditState
): Promise<PickedVideo> {
  const total = await resolveDurationMs(picked);
  const start = Math.max(0, Math.min(state.trimStartMs, total));
  const end = Math.max(start + 500, Math.min(state.trimEndMs, total || state.trimEndMs));
  const span = end - start;
  if (Platform.OS === 'web') {
    if (span >= total && !state.muteAudio) return picked;
    return {
      ...picked,
      durationMs: Math.min(span, COMPOSER_VIDEO_MAX_MS),
    };
  }
  const mod = loadVideoTrim();
  if (!mod?.trim) {
    return {
      ...picked,
      durationMs: Math.min(span, COMPOSER_VIDEO_MAX_MS),
    };
  }
  const result = await mod.trim(picked.uri, {
    startTime: start,
    endTime: end,
    saveToPhoto: false,
    type: 'video',
    outputExt: picked.ext || 'mp4',
    removeAfterSavedToPhoto: true,
    removeAfterFailedToSavePhoto: true,
    enablePreciseTrimming: true,
    removeAudio: state.muteAudio,
    speed: 1,
  });
  if (!result.success) {
    throw new Error('Video trim failed');
  }
  return pickedVideoFromTrimResult(picked, result);
}

/** Auto-keep first 60 seconds when clip is longer and user did not edit. */
export async function autoTrimVideoToMax(picked: PickedVideo): Promise<PickedVideo> {
  const total = await resolveDurationMs(picked);
  if (total <= COMPOSER_VIDEO_MAX_MS) return picked;
  if (!isVideoTrimNativeAvailable()) {
    return { ...picked, durationMs: COMPOSER_VIDEO_MAX_MS };
  }
  try {
    return await exportComposerVideoTrim(picked, initialVideoEditState(total));
  } catch (e) {
    console.warn('[composerVideoEditor] autoTrimVideoToMax', e);
    return { ...picked, durationMs: COMPOSER_VIDEO_MAX_MS };
  }
}

let activeStudioPromise: {
  finish: (value: PickedVideo | null) => void;
  fail: (message: string) => void;
  picked: PickedVideo;
} | null = null;

let studioListenersAttached = false;

function videoTrimNative(): VideoTrimModule['default'] | null {
  const mod = loadVideoTrim();
  return mod?.default ?? (mod as VideoTrimModule['default'] | null);
}

function attachStudioListenersOnce() {
  if (studioListenersAttached || Platform.OS === 'web') return;
  const VideoTrim = videoTrimNative();
  if (!VideoTrim) return;
  studioListenersAttached = true;
  VideoTrim.onFinishTrimming?.((payload) => {
    if (!activeStudioPromise) return;
    const { picked, finish } = activeStudioPromise;
    activeStudioPromise = null;
    finish(pickedVideoFromTrimResult(picked, { ...payload, success: true }));
  });
  VideoTrim.onCancel?.(() => {
    if (!activeStudioPromise) return;
    const { finish } = activeStudioPromise;
    activeStudioPromise = null;
    finish(null);
  });
  VideoTrim.onError?.((e) => {
    if (!activeStudioPromise) return;
    const { fail } = activeStudioPromise;
    activeStudioPromise = null;
    fail(e.message || 'Video edit failed');
  });
}

/**
 * Opens the native trim/crop/mute studio (mobile). Resolves with edited video or null if cancelled.
 */
export function openNativeComposerVideoStudio(picked: PickedVideo): Promise<PickedVideo | null> {
  if (Platform.OS === 'web') return Promise.resolve(null);
  const mod = loadVideoTrim();
  const showEditor = mod?.showEditor ?? videoTrimNative()?.showEditor;
  if (!showEditor || !mod?.isValidFile) {
    return Promise.resolve(null);
  }

  attachStudioListenersOnce();

  return new Promise((resolve, reject) => {
    if (activeStudioPromise) {
      reject(new Error('Video editor is already open'));
      return;
    }

    activeStudioPromise = {
      picked,
      finish: resolve,
      fail: reject,
    };

    void (async () => {
      try {
        const meta = await mod.isValidFile!(picked.uri);
        if (!meta.isValid) {
          activeStudioPromise = null;
          reject(new Error('Invalid video file'));
          return;
        }
        showEditor(picked.uri, editorDefaults(picked));
      } catch (e) {
        activeStudioPromise = null;
        reject(e instanceof Error ? e : new Error(String(e)));
      }
    })();
  });
}

export function isVideoTrimNativeAvailable(): boolean {
  if (Platform.OS === 'web') return false;
  const mod = loadVideoTrim();
  if (!mod) return false;
  try {
    const showEditor = mod.showEditor ?? videoTrimNative()?.showEditor;
    return typeof showEditor === 'function';
  } catch {
    return false;
  }
}
