import { Audio as ExpoAudio } from '../lib/expoAv';
import * as LegacyFileSystem from 'expo-file-system/legacy';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

import { registerExpoSound, safeUnloadExpoSound } from '../lib/safeExpoAudio';
import { sanitizePublicMediaUrl } from '../lib/sanitizeMediaUrl';

export type AudioSource =
  | { kind: 'uri'; uri: string; mimeType?: string }
  | { kind: 'remote'; url: string; mimeType?: string }
  | { kind: 'base64'; data: string; mimeType: string };

const SPEEDS = [1, 1.5, 2] as const;
export type PlaybackSpeed = (typeof SPEEDS)[number];

function extFromMime(mime: string) {
  const m = mime.toLowerCase();
  if (m.includes('webm')) return 'webm';
  if (m.includes('mp4') || m.includes('m4a')) return 'm4a';
  return 'bin';
}

function resolveSrc(source: AudioSource | null): string {
  if (!source) return '';
  if (source.kind === 'remote') {
    const raw = source.url.trim();
    return raw.startsWith('http') ? sanitizePublicMediaUrl(raw) || raw : raw;
  }
  if (source.kind === 'uri') return source.uri;
  return `data:${source.mimeType};base64,${source.data}`;
}

function isPlayableUri(raw: string): boolean {
  const s = raw.trim().toLowerCase();
  return s.startsWith('file://') || s.startsWith('http://') || s.startsWith('https://');
}

export function useAudioPlayer(messageId: string, source: AudioSource | null, durationMs: number) {
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [positionMs, setPositionMs] = useState(0);
  const [error, setError] = useState(false);
  const [rate, setRateState] = useState<PlaybackSpeed>(1);

  const soundRef = useRef<ExpoAudio.Sound | null>(null);
  const fileRef = useRef<string | null>(null);
  const webAudioRef = useRef<HTMLAudioElement | null>(null);
  const tickRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const clearTick = useCallback(() => {
    if (tickRef.current) {
      clearInterval(tickRef.current);
      tickRef.current = null;
    }
  }, []);

  const cleanup = useCallback(async () => {
    clearTick();
    const s = soundRef.current;
    soundRef.current = null;
    if (s) {
      await safeUnloadExpoSound(s);
    }
    const f = fileRef.current;
    fileRef.current = null;
    if (f) {
      try {
        await LegacyFileSystem.deleteAsync(f, { idempotent: true });
      } catch {
        /* */
      }
    }
    const a = webAudioRef.current;
    webAudioRef.current = null;
    if (a) {
      try {
        a.pause();
        a.src = '';
      } catch {
        /* */
      }
    }
    setPlaying(false);
    setPositionMs(0);
  }, [clearTick]);

  useEffect(() => {
    return () => {
      clearTick();
      const s = soundRef.current;
      soundRef.current = null;
      if (s) {
        void safeUnloadExpoSound(s);
      }
      const f = fileRef.current;
      fileRef.current = null;
      if (f) {
        void LegacyFileSystem.deleteAsync(f, { idempotent: true }).catch(() => {});
      }
      const a = webAudioRef.current;
      webAudioRef.current = null;
      if (a) {
        try {
          a.pause();
          a.src = '';
        } catch {
          /* */
        }
      }
    };
  }, [clearTick]);

  useEffect(() => {
    void cleanup();
    setError(false);
  }, [source, cleanup]);

  useEffect(() => {
    if (Platform.OS !== 'web' || !source) return;
    const src = resolveSrc(source);
    if (!src) return;
    const HtmlAudio = globalThis.Audio;
    const a = webAudioRef.current ?? new HtmlAudio();
    webAudioRef.current = a;
    a.playbackRate = rate;
    const onTime = () => setPositionMs((a.currentTime || 0) * 1000);
    const onEnded = () => {
      setPlaying(false);
      setPositionMs(durationMs);
      clearTick();
    };
    const onErr = () => {
      setError(true);
      setPlaying(false);
    };
    a.addEventListener('timeupdate', onTime);
    a.addEventListener('ended', onEnded);
    a.addEventListener('error', onErr);
    try {
      a.pause();
      a.currentTime = 0;
      if (a.src !== src) a.src = src;
      setError(false);
      setPlaying(false);
      setPositionMs(0);
    } catch {
      setError(true);
    }
    return () => {
      a.removeEventListener('timeupdate', onTime);
      a.removeEventListener('ended', onEnded);
      a.removeEventListener('error', onErr);
    };
  }, [source, messageId, durationMs, rate, clearTick]);

  const cycleRate = useCallback(() => {
    setRateState((r) => {
      const i = SPEEDS.indexOf(r);
      return SPEEDS[(i + 1) % SPEEDS.length];
    });
  }, []);

  useEffect(() => {
    if (Platform.OS === 'web' && webAudioRef.current) {
      webAudioRef.current.playbackRate = rate;
    }
  }, [rate]);

  const playNative = useCallback(async () => {
    if (!source) return;
    await ExpoAudio.setAudioModeAsync({
      allowsRecordingIOS: false,
      playsInSilentModeIOS: true,
      staysActiveInBackground: false,
      shouldDuckAndroid: true,
      playThroughEarpieceAndroid: false,
    });

    let uri = '';
    if (source.kind === 'remote') {
      uri = resolveSrc(source);
      if (!isPlayableUri(uri)) {
        throw new Error(`Unsupported remote audio URI: ${uri.slice(0, 48)}`);
      }
    } else if (source.kind === 'uri') {
      uri = source.uri.trim();
      if (!isPlayableUri(uri)) {
        throw new Error(`Unsupported local audio URI: ${uri.slice(0, 48)}`);
      }
    } else {
      const base = LegacyFileSystem.cacheDirectory;
      if (!base) {
        uri = `data:${source.mimeType};base64,${source.data}`;
      } else {
        const path = `${base}circle-play-${messageId}.${extFromMime(source.mimeType)}`;
        await LegacyFileSystem.writeAsStringAsync(path, source.data, {
          encoding: LegacyFileSystem.EncodingType.Base64,
        });
        fileRef.current = path;
        uri = path;
      }
    }

    let soundObj: { sound: ExpoAudio.Sound };
    try {
      soundObj = await ExpoAudio.Sound.createAsync(
        { uri },
        { shouldPlay: true, rate },
        (st) => {
          if (!st.isLoaded) return;
          setPositionMs(st.positionMillis ?? 0);
          if (st.didJustFinish) {
            setPlaying(false);
            setPositionMs(durationMs);
            clearTick();
          }
        }
      );
    } catch (e) {
      console.warn('[audio] createAsync failed', { messageId, uri, error: e });
      throw e;
    }
    const { sound } = soundObj;
    registerExpoSound(sound);
    soundRef.current = sound;
    clearTick();
    tickRef.current = setInterval(async () => {
      const snd = soundRef.current;
      if (!snd) return;
      try {
        const st = await snd.getStatusAsync();
        if (st.isLoaded) setPositionMs(st.positionMillis ?? 0);
      } catch {
        /* */
      }
    }, 120);
  }, [clearTick, durationMs, messageId, rate, source]);

  const toggle = useCallback(async () => {
    if (!source || busy) return;
    if (Platform.OS === 'web') {
      const a = webAudioRef.current;
      if (!a || !resolveSrc(source)) return;
      setBusy(true);
      try {
        if (a.paused) {
          a.playbackRate = rate;
          await a.play();
          setPlaying(true);
          clearTick();
          tickRef.current = setInterval(() => {
            setPositionMs((webAudioRef.current?.currentTime ?? 0) * 1000);
          }, 100);
        } else {
          a.pause();
          setPlaying(false);
          clearTick();
        }
      } catch {
        setError(true);
        setPlaying(false);
      } finally {
        setBusy(false);
      }
      return;
    }

    const existing = soundRef.current;
    if (existing) {
      try {
        const st = await existing.getStatusAsync();
        if (st.isLoaded && st.isPlaying) {
          await existing.pauseAsync();
          setPlaying(false);
          clearTick();
          return;
        }
        if (st.isLoaded && !st.isPlaying) {
          await existing.setRateAsync(rate, true);
          await existing.playAsync();
          setPlaying(true);
          clearTick();
          tickRef.current = setInterval(async () => {
            const snd = soundRef.current;
            if (!snd) return;
            try {
              const st2 = await snd.getStatusAsync();
              if (st2.isLoaded) setPositionMs(st2.positionMillis ?? 0);
            } catch {
              /* */
            }
          }, 120);
          return;
        }
      } catch {
        await cleanup();
      }
    }

    setBusy(true);
    try {
      await playNative();
      setPlaying(true);
      setError(false);
    } catch (e) {
      console.warn('[audio]', e);
      setError(true);
      await cleanup();
    } finally {
      setBusy(false);
    }
  }, [busy, cleanup, clearTick, playNative, rate, source]);

  const seekRatio = useCallback(
    async (ratio: number) => {
      const r = Math.max(0, Math.min(1, ratio));
      const pos = r * durationMs;
      if (Platform.OS === 'web') {
        const a = webAudioRef.current;
        if (a) {
          a.currentTime = pos / 1000;
          setPositionMs(pos);
        }
        return;
      }
      const s = soundRef.current;
      if (s) {
        try {
          await s.setPositionAsync(pos);
          setPositionMs(pos);
        } catch {
          /* */
        }
      }
    },
    [durationMs]
  );

  return {
    playing,
    busy,
    positionMs,
    durationMs,
    error,
    rate,
    cycleRate,
    toggle,
    seekRatio,
    progress: durationMs > 0 ? positionMs / durationMs : 0,
  };
}
