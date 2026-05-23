import { Audio } from '../lib/expoAv';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, type AppStateStatus, Platform } from 'react-native';

import {
  VOICE_HOLD_COMMIT_MS,
  VOICE_MAX_DURATION_MS,
  VOICE_MIN_SEND_MS,
  VOICE_WARN_REMAINING_MS,
  type HoldReleaseBehavior,
} from '../lib/voiceRecorderConfig';
import type { VoiceCapturePayload } from '../lib/voiceSend';
import { ensureExpoAvEnabled } from '../lib/safeExpoAudio';

export type VoiceRecorderPhase = 'idle' | 'recording' | 'paused' | 'preview' | 'error';

export type UseVoiceRecorderOptions = {
  connected: boolean;
  onSendRequested: (payload: VoiceCapturePayload) => void | Promise<void>;
  holdReleaseBehavior?: HoldReleaseBehavior;
};

function hapticLight() {
  if (Platform.OS === 'web') return;
  void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
}

function hapticSuccess() {
  if (Platform.OS === 'web') return;
  void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
}

function dbToLevel(m?: number) {
  if (typeof m !== 'number' || Number.isNaN(m)) return 0.12;
  const n = (m + 160) / 160;
  return Math.max(0.05, Math.min(1, n));
}

async function setNativePlaybackMode() {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: false,
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
    shouldDuckAndroid: true,
    playThroughEarpieceAndroid: false,
  });
}

async function setNativeRecordingMode() {
  await Audio.setAudioModeAsync({
    allowsRecordingIOS: true,
    playsInSilentModeIOS: true,
    staysActiveInBackground: false,
    shouldDuckAndroid: true,
    playThroughEarpieceAndroid: false,
  });
}

const BAR_CAP = 40;

export function useVoiceRecorder(options: UseVoiceRecorderOptions) {
  const { connected, onSendRequested, holdReleaseBehavior = 'review' } = options;

  const [phase, setPhase] = useState<VoiceRecorderPhase>('idle');
  const [durationMs, setDurationMs] = useState(0);
  const [nearLimit, setNearLimit] = useState(false);
  const [locked, setLocked] = useState(false);
  const lockedRef = useRef(false);
  useEffect(() => {
    lockedRef.current = locked;
  }, [locked]);
  const [slideCancel, setSlideCancel] = useState(false);
  const [waveformLevels, setWaveformLevels] = useState<number[]>(() =>
    Array.from({ length: BAR_CAP }, () => 0.08)
  );
  const [canPause, setCanPause] = useState(true);
  const [errMsg, setErrMsg] = useState<string | null>(null);
  /** When true, show recording chrome overlay; mic stays mounted in ChatComposer until this flips. */
  const [chromeVisible, setChromeVisible] = useState(false);
  const phaseRef = useRef<VoiceRecorderPhase>('idle');
  useEffect(() => {
    phaseRef.current = phase;
  }, [phase]);

  const fingerDownRef = useRef(false);
  const holdCommittedRef = useRef(false);
  const holdTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const sessionBusyRef = useRef(false);
  const ignoreAppStateUntilRef = useRef(0);

  /** Single native `Audio.Recording` at a time; must be cleared after stop/unload or expo-av throws. */
  const nativeRecRef = useRef<Audio.Recording | null>(null);
  /**
   * expo-av allows only one prepared recorder globally (`_recorderExists`). Serialize every
   * unload / prepare / stop so discard, unmount, and finalize never race a new session.
   */
  const nativeExclusiveRef = useRef(Promise.resolve());
  const webMrRef = useRef<MediaRecorder | null>(null);
  const webStreamRef = useRef<MediaStream | null>(null);
  const webChunksRef = useRef<BlobPart[]>([]);
  const webMicRequestRef = useRef<AbortController | null>(null);
  const webAudioCtxRef = useRef<AudioContext | null>(null);
  const webAnalyserRef = useRef<AnalyserNode | null>(null);
  const webMeterRafRef = useRef<number | null>(null);
  const levelsRingRef = useRef<number[]>([]);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const maxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pausedAccumRef = useRef(0);
  const pauseStartedRef = useRef<number | null>(null);
  const recordingStartedWallRef = useRef(0);
  const previewPayloadRef = useRef<VoiceCapturePayload | null>(null);
  const [previewPayload, setPreviewPayload] = useState<VoiceCapturePayload | null>(null);

  const clearTick = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const clearMaxTimer = useCallback(() => {
    if (maxTimerRef.current) {
      clearTimeout(maxTimerRef.current);
      maxTimerRef.current = null;
    }
  }, []);

  const clearHoldTimer = useCallback(() => {
    if (holdTimerRef.current) {
      clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
  }, []);

  const stopWebMetering = useCallback(() => {
    if (webMeterRafRef.current != null) {
      cancelAnimationFrame(webMeterRafRef.current);
      webMeterRafRef.current = null;
    }
    const ctx = webAudioCtxRef.current;
    webAudioCtxRef.current = null;
    webAnalyserRef.current = null;
    if (ctx && ctx.state !== 'closed') {
      void ctx.close().catch(() => {});
    }
  }, []);

  /** Stops MediaRecorder + mic tracks; safe to call from discard, errors, and unmount. */
  const disposeWebMicSession = useCallback(() => {
    stopWebMetering();
    webMicRequestRef.current?.abort();
    webMicRequestRef.current = null;
    const stream = webStreamRef.current;
    webStreamRef.current = null;
    const mr = webMrRef.current;
    webMrRef.current = null;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (mr && mr.state !== 'inactive') {
      try {
        mr.stop();
      } catch {
        /* */
      }
    }
    webChunksRef.current = [];
  }, [stopWebMetering]);

  const pushLevel = useCallback((v: number) => {
    const ring = levelsRingRef.current;
    ring.push(Math.max(0.06, Math.min(1, v)));
    if (ring.length > BAR_CAP * 3) ring.splice(0, ring.length - BAR_CAP * 3);
    setWaveformLevels(ring.slice(-BAR_CAP));
  }, []);

  const resetLevels = useCallback(() => {
    levelsRingRef.current = [];
    setWaveformLevels(Array.from({ length: BAR_CAP }, () => 0.08));
  }, []);

  const stopWebCapture = useCallback(async (): Promise<VoiceCapturePayload | null> => {
    stopWebMetering();
    const stream = webStreamRef.current;
    webStreamRef.current = null;
    const mr = webMrRef.current;
    webMrRef.current = null;
    if (stream) stream.getTracks().forEach((t) => t.stop());
    if (!mr || mr.state === 'inactive') {
      webChunksRef.current = [];
      return null;
    }
    return new Promise((resolve) => {
      mr.onstop = () => {
        try {
          const wall = Math.max(
            0,
            Date.now() - recordingStartedWallRef.current - pausedAccumRef.current
          );
          const chunks = webChunksRef.current;
          webChunksRef.current = [];
          const mime = mr.mimeType || 'audio/webm';
          const blob = new Blob(chunks, { type: mime });
          if (wall < VOICE_MIN_SEND_MS || blob.size < 80) {
            resolve(null);
            return;
          }
          resolve({ mimeType: mime, durationMs: wall, blob });
        } catch {
          resolve(null);
        }
      };
      try {
        mr.stop();
      } catch {
        webChunksRef.current = [];
        resolve(null);
      }
    });
  }, [stopWebMetering]);

  /**
   * Fully releases one `Audio.Recording` instance (expo-av allows only one prepared recorder).
   */
  const unloadNativeRecordingObject = useCallback(async (rec: Audio.Recording | null) => {
    if (!rec) return;
    try {
      await rec.stopAndUnloadAsync();
    } catch {
      /* already unloaded or invalid state */
    }
    await setNativePlaybackMode().catch(() => {});
  }, []);

  const enqueueNative = useCallback(<T,>(fn: () => Promise<T>): Promise<T> => {
    const prev = nativeExclusiveRef.current;
    const out = prev.then(() => fn(), () => fn());
    nativeExclusiveRef.current = out.then(
      () => undefined as void,
      () => undefined as void
    );
    return out;
  }, []);

  /** Direct unload (call only from inside `enqueueNative` or on web). */
  const unloadNativeFromRefImpl = useCallback(async () => {
    const rec = nativeRecRef.current;
    nativeRecRef.current = null;
    await unloadNativeRecordingObject(rec);
  }, [unloadNativeRecordingObject]);

  /**
   * Queued unload on native — never overlaps prepare/stop (fixes orphaned `_recorderExists`).
   */
  const unloadNativeFromRef = useCallback(async () => {
    if (Platform.OS === 'web') {
      await unloadNativeFromRefImpl();
      return;
    }
    await enqueueNative(() => unloadNativeFromRefImpl());
  }, [enqueueNative, unloadNativeFromRefImpl]);

  const stopNativeCapture = useCallback(async (): Promise<VoiceCapturePayload | null> => {
    if (Platform.OS === 'web') return null;
    return enqueueNative(async () => {
      const rec = nativeRecRef.current;
      nativeRecRef.current = null;
      if (!rec) return null;
      try {
        let dur = Math.round(Date.now() - recordingStartedWallRef.current - pausedAccumRef.current);
        try {
          const st = await rec.getStatusAsync();
          if (typeof st.durationMillis === 'number' && st.durationMillis > 0) {
            dur = Math.round(st.durationMillis);
          }
        } catch {
          /* */
        }
        await rec.stopAndUnloadAsync();
        const uri = rec.getURI();
        await setNativePlaybackMode().catch(() => {});
        if (!uri || dur < VOICE_MIN_SEND_MS) {
          return null;
        }
        return { mimeType: 'audio/m4a', durationMs: dur, fileUri: uri };
      } catch {
        await setNativePlaybackMode().catch(() => {});
        return null;
      }
    });
  }, [enqueueNative]);

  const resetIdle = useCallback(() => {
    phaseRef.current = 'idle';
    clearTick();
    clearMaxTimer();
    clearHoldTimer();
    stopWebMetering();
    fingerDownRef.current = false;
    holdCommittedRef.current = false;
    sessionBusyRef.current = false;
    setPreviewPayload(null);
    pausedAccumRef.current = 0;
    pauseStartedRef.current = null;
    previewPayloadRef.current = null;
    setPhase('idle');
    setDurationMs(0);
    setNearLimit(false);
    setLocked(false);
    setSlideCancel(false);
    setErrMsg(null);
    setChromeVisible(false);
    resetLevels();
  }, [clearHoldTimer, clearMaxTimer, clearTick, resetLevels, stopWebMetering]);

  const finalizeCapture = useCallback(async (): Promise<VoiceCapturePayload | null> => {
    clearTick();
    clearMaxTimer();
    stopWebMetering();
    if (Platform.OS === 'web' && webMrRef.current == null) {
      webMicRequestRef.current?.abort();
      webMicRequestRef.current = null;
    }
    pauseStartedRef.current = null;
    return Platform.OS === 'web' ? await stopWebCapture() : await stopNativeCapture();
  }, [clearMaxTimer, clearTick, stopWebCapture, stopWebMetering, stopNativeCapture]);

  const applyAutoStop = useCallback(async () => {
    clearTick();
    clearMaxTimer();
    setNearLimit(true);
    const payload = await finalizeCapture();
    if (!payload) {
      resetIdle();
      return;
    }
    previewPayloadRef.current = payload;
    setPreviewPayload(payload);
    setDurationMs(payload.durationMs);
    phaseRef.current = 'preview';
    setPhase('preview');
    setChromeVisible(true);
    sessionBusyRef.current = false;
    hapticLight();
  }, [clearMaxTimer, clearTick, finalizeCapture, resetIdle]);

  const startTicking = useCallback(() => {
    clearTick();
    recordingStartedWallRef.current = Date.now();
    pausedAccumRef.current = 0;
    pauseStartedRef.current = null;
    tickRef.current = setInterval(async () => {
      if (pauseStartedRef.current != null) return;
      let elapsed = Date.now() - recordingStartedWallRef.current - pausedAccumRef.current;
      if (Platform.OS !== 'web') {
        const rec = nativeRecRef.current;
        if (rec) {
          try {
            const st = await rec.getStatusAsync();
            if (st.isRecording && typeof st.durationMillis === 'number') {
              elapsed = st.durationMillis;
            }
            if (typeof st.metering === 'number') {
              pushLevel(dbToLevel(st.metering));
            }
          } catch {
            /* */
          }
        }
      }
      setDurationMs(elapsed);
      setNearLimit(elapsed >= VOICE_MAX_DURATION_MS - VOICE_WARN_REMAINING_MS);
      if (elapsed >= VOICE_MAX_DURATION_MS) {
        clearTick();
        void applyAutoStop();
      }
    }, 90);
  }, [applyAutoStop, clearTick, pushLevel]);

  const startWebMetering = useCallback(
    (stream: MediaStream) => {
      stopWebMetering();
      try {
        const w = window as unknown as {
          AudioContext: typeof AudioContext;
          webkitAudioContext?: typeof AudioContext;
        };
        const Ctx = w.AudioContext || w.webkitAudioContext;
        if (!Ctx) return;
        const ctx = new Ctx();
        webAudioCtxRef.current = ctx;
        const src = ctx.createMediaStreamSource(stream);
        const an = ctx.createAnalyser();
        an.fftSize = 256;
        an.smoothingTimeConstant = 0.62;
        src.connect(an);
        webAnalyserRef.current = an;
        const data = new Uint8Array(an.frequencyBinCount);
        const loop = () => {
          const a = webAnalyserRef.current;
          if (!a) return;
          a.getByteFrequencyData(data);
          let s = 0;
          const n = Math.min(28, data.length);
          for (let i = 0; i < n; i++) s += data[i];
          const avg = s / (n * 255);
          pushLevel(avg * 1.4 + 0.04);
          webMeterRafRef.current = requestAnimationFrame(loop);
        };
        webMeterRafRef.current = requestAnimationFrame(loop);
      } catch {
        /* optional */
      }
    },
    [pushLevel, stopWebMetering]
  );

  const beginWebRecording = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      Alert.alert('Microphone unavailable', 'Your browser cannot access the microphone.');
      throw new Error('no_mic');
    }
    webMicRequestRef.current?.abort();
    const ac = new AbortController();
    webMicRequestRef.current = ac;
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: true,
        signal: ac.signal,
      } as MediaStreamConstraints);
    } catch (e: unknown) {
      webMicRequestRef.current = null;
      const name = e && typeof e === 'object' && 'name' in e ? String((e as { name: string }).name) : '';
      if (name === 'AbortError') throw new Error('aborted');
      throw e;
    }
    webMicRequestRef.current = null;
    webStreamRef.current = stream;
    startWebMetering(stream);
    const candidates = ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4'];
    let mime = '';
    for (const c of candidates) {
      if (typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(c)) {
        mime = c;
        break;
      }
    }
    const mr = mime ? new MediaRecorder(stream, { mimeType: mime }) : new MediaRecorder(stream);
    webChunksRef.current = [];
    mr.ondataavailable = (ev) => {
      if (ev.data && ev.data.size > 0) webChunksRef.current.push(ev.data);
    };
    mr.start(220);
    webMrRef.current = mr;
  }, [startWebMetering]);

  const beginNativeRecording = useCallback(async () => {
    if (Platform.OS === 'web') return;

    await enqueueNative(async () => {
      await ensureExpoAvEnabled();
      const perm = await Audio.requestPermissionsAsync();
      if (perm.status !== 'granted') {
        Alert.alert(
          'Microphone permission',
          'Allow microphone access in Settings to send voice messages.'
        );
        throw new Error('perm');
      }

      await unloadNativeFromRefImpl();
      await setNativeRecordingMode();

      const tryPrepareAndStart = async (rec: Audio.Recording) => {
        await rec.prepareToRecordAsync(Audio.RecordingOptionsPresets.HIGH_QUALITY);
        nativeRecRef.current = rec;
        rec.setOnRecordingStatusUpdate((st) => {
          if (!st.isRecording || typeof st.metering !== 'number') return;
          pushLevel(dbToLevel(st.metering));
        });
        await rec.startAsync();
      };

      let recording = new Audio.Recording();
      try {
        await tryPrepareAndStart(recording);
      } catch (e) {
        nativeRecRef.current = null;
        await unloadNativeRecordingObject(recording);
        const msg = e instanceof Error ? e.message : String(e);
        if (msg.includes('Only one Recording')) {
          await unloadNativeFromRefImpl();
          await setNativePlaybackMode().catch(() => {});
          await new Promise((r) => setTimeout(r, 120));
          recording = new Audio.Recording();
          await tryPrepareAndStart(recording);
        } else {
          throw e;
        }
      }
    });
  }, [enqueueNative, pushLevel, unloadNativeFromRefImpl, unloadNativeRecordingObject]);

  const beginEngine = useCallback(async () => {
    resetLevels();
    setErrMsg(null);
    /** Sync before any await so `onMicPressIn` cannot start twice in the same frame. */
    phaseRef.current = 'recording';
    setPhase('recording');
    try {
      if (Platform.OS === 'web') {
        await beginWebRecording();
      } else {
        await beginNativeRecording();
      }
      startTicking();
      clearMaxTimer();
      maxTimerRef.current = setTimeout(() => {
        void applyAutoStop();
      }, VOICE_MAX_DURATION_MS + 150);
      hapticLight();
    } catch (e) {
      clearTick();
      clearMaxTimer();
      clearHoldTimer();
      await unloadNativeFromRef();
      disposeWebMicSession();
      sessionBusyRef.current = false;
      fingerDownRef.current = false;
      resetIdle();
      throw e;
    }
  }, [
    applyAutoStop,
    beginNativeRecording,
    beginWebRecording,
    clearHoldTimer,
    clearMaxTimer,
    clearTick,
    disposeWebMicSession,
    resetIdle,
    resetLevels,
    startTicking,
    unloadNativeFromRef,
  ]);

  const pauseEngine = useCallback(async () => {
    if (phaseRef.current !== 'recording') return;
    pauseStartedRef.current = Date.now();
    setChromeVisible(true);
    phaseRef.current = 'paused';
    setPhase('paused');
    clearTick();
    try {
      if (Platform.OS === 'web') {
        webMrRef.current?.pause();
      } else {
        const rec = nativeRecRef.current;
        if (rec) await rec.pauseAsync();
      }
    } catch {
      setCanPause(false);
      pauseStartedRef.current = null;
      phaseRef.current = 'recording';
      setPhase('recording');
      startTicking();
    }
  }, [startTicking, clearTick]);

  const resumeEngine = useCallback(async () => {
    if (phaseRef.current !== 'paused') return;
    const p = pauseStartedRef.current;
    if (p != null) {
      pausedAccumRef.current += Date.now() - p;
      pauseStartedRef.current = null;
    }
    phaseRef.current = 'recording';
    setPhase('recording');
    try {
      if (Platform.OS === 'web') {
        webMrRef.current?.resume();
      } else {
        const rec = nativeRecRef.current;
        if (rec) await rec.startAsync();
      }
    } catch {
      await unloadNativeFromRef();
      disposeWebMicSession();
      setErrMsg('Could not resume recording.');
      phaseRef.current = 'error';
      setPhase('error');
      return;
    }
    startTicking();
  }, [disposeWebMicSession, startTicking, unloadNativeFromRef]);

  const discardSession = useCallback(async () => {
    hapticLight();
    previewPayloadRef.current = null;
    clearTick();
    clearMaxTimer();
    clearHoldTimer();
    disposeWebMicSession();
    await unloadNativeFromRef();
    resetIdle();
  }, [clearHoldTimer, clearMaxTimer, clearTick, disposeWebMicSession, resetIdle, unloadNativeFromRef]);

  const stopToPreview = useCallback(async () => {
    const payload = await finalizeCapture();
    if (!payload) {
      resetIdle();
      return;
    }
    previewPayloadRef.current = payload;
    setPreviewPayload(payload);
    setDurationMs(payload.durationMs);
    phaseRef.current = 'preview';
    setPhase('preview');
    setChromeVisible(true);
    hapticLight();
  }, [finalizeCapture, resetIdle]);

  const sendFromPreview = useCallback(async () => {
    const p = previewPayloadRef.current;
    if (!p) {
      resetIdle();
      return;
    }
    previewPayloadRef.current = null;
    setPreviewPayload(null);
    hapticSuccess();
    await Promise.resolve(onSendRequested(p));
    resetIdle();
  }, [onSendRequested, resetIdle]);

  const onMicPressIn = useCallback(() => {
    if (!connected || sessionBusyRef.current) return;
    if (phaseRef.current !== 'idle') return;
    /** Android permission/system overlays can momentarily blur app state; don't auto-discard immediately. */
    ignoreAppStateUntilRef.current = Date.now() + 7000;
    sessionBusyRef.current = true;
    fingerDownRef.current = true;
    holdCommittedRef.current = false;
    setChromeVisible(false);
    clearHoldTimer();
    void (async () => {
      try {
        await beginEngine();
      } catch (e) {
        sessionBusyRef.current = false;
        fingerDownRef.current = false;
        const msg = e instanceof Error ? e.message : String(e);
        if (msg === 'aborted' || msg === 'perm' || msg === 'no_mic') {
          resetIdle();
          return;
        }
        console.warn('[voice] start', e);
        Alert.alert('Recording failed', msg || 'Could not start recording.');
        await discardSession();
        return;
      }
      sessionBusyRef.current = false;
      holdTimerRef.current = setTimeout(() => {
        if (fingerDownRef.current) {
          holdCommittedRef.current = true;
          setChromeVisible(true);
        }
      }, VOICE_HOLD_COMMIT_MS);
    })();
  }, [beginEngine, clearHoldTimer, connected, discardSession, resetIdle]);

  const onMicPressOut = useCallback(() => {
    fingerDownRef.current = false;
    clearHoldTimer();
    if (lockedRef.current) return;
    if (!holdCommittedRef.current) {
      /* Short tap → hands-free: keep recording */
      setChromeVisible(true);
      return;
    }
    /* Hold release */
    if (holdReleaseBehavior === 'send') {
      void (async () => {
        const payload = await finalizeCapture();
        sessionBusyRef.current = false;
        if (!payload) {
          resetIdle();
          return;
        }
        hapticSuccess();
        await Promise.resolve(onSendRequested(payload));
        resetIdle();
      })();
    } else {
      void (async () => {
        await stopToPreview();
        sessionBusyRef.current = false;
      })();
    }
  }, [
    clearHoldTimer,
    discardSession,
    finalizeCapture,
    holdReleaseBehavior,
    onSendRequested,
    resetIdle,
    stopToPreview,
  ]);

  useEffect(() => {
    const sub = (s: AppStateStatus) => {
      if (Date.now() < ignoreAppStateUntilRef.current) return;
      if (s !== 'active' && (phase === 'recording' || phase === 'paused')) {
        void discardSession();
      }
    };
    const subId = AppState.addEventListener('change', sub);
    return () => subId.remove();
  }, [discardSession, phase]);

  /** Screen unmount / navigation away: release expo-av recorder and web mic without React state updates. */
  useEffect(() => {
    return () => {
      void (async () => {
        clearTick();
        clearMaxTimer();
        clearHoldTimer();
        if (Platform.OS !== 'web') {
          await enqueueNative(() => unloadNativeFromRefImpl());
        } else {
          await unloadNativeFromRefImpl();
        }
        disposeWebMicSession();
        await setNativePlaybackMode().catch(() => {});
      })();
    };
  }, [
    clearHoldTimer,
    clearMaxTimer,
    clearTick,
    disposeWebMicSession,
    enqueueNative,
    unloadNativeFromRefImpl,
  ]);

  return {
    phase,
    chromeVisible,
    durationMs,
    nearLimit,
    locked,
    slideCancel,
    waveformLevels,
    canPause,
    errMsg,
    maxDurationMs: VOICE_MAX_DURATION_MS,
    setLocked: (v: boolean) => {
      setLocked(v);
      if (v) hapticLight();
    },
    setSlideCancel: (v: boolean) => setSlideCancel(v),
    pauseEngine,
    resumeEngine,
    stopToPreview,
    discardSession,
    sendFromPreview,
    previewPayload,
    onMicPressIn,
    onMicPressOut,
    resetIdle,
  };
}

export type VoiceRecorderControls = ReturnType<typeof useVoiceRecorder>;
