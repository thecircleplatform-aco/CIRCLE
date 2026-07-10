import { Audio } from 'expo-av';
import { Platform, Vibration } from 'react-native';

import { uiImpactLight, uiImpactSuccess } from './haptics';
import { registerExpoSound } from './safeExpoAudio';

const REGISTER_SOUND_SUCCESS = require('../assets/sounds/register-step-success.wav');
const REGISTER_SOUND_FAIL = require('../assets/sounds/register-step-fail.wav');

const VOLUME = 0.82;

let successSound: Audio.Sound | null = null;
let failSound: Audio.Sound | null = null;
let loading: Partial<Record<'success' | 'fail', Promise<Audio.Sound | null>>> = {};

type WebCtx = { ctx: AudioContext; master: GainNode };
let webCtx: WebCtx | null = null;

function getWebCtx(): WebCtx | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!webCtx) {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = VOLUME;
    master.connect(ctx.destination);
    webCtx = { ctx, master };
  }
  if (webCtx.ctx.state === 'suspended') {
    void webCtx.ctx.resume();
  }
  return webCtx;
}

function playWebTone(
  frequencies: number[],
  durations: number[],
  type: OscillatorType,
  gainPeak: number
) {
  const pack = getWebCtx();
  if (!pack) return;
  const { ctx, master } = pack;
  const now = ctx.currentTime;
  let t = now;
  frequencies.forEach((freq, i) => {
    const dur = durations[i] ?? 0.12;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.0001, t);
    gain.gain.exponentialRampToValueAtTime(gainPeak, t + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
    t += dur * 0.72;
  });
}

function playWebSuccess() {
  playWebTone([523.25, 659.25, 783.99], [0.1, 0.1, 0.16], 'sine', 0.22);
  playWebTone([1046.5], [0.08], 'triangle', 0.06);
}

function playWebFail() {
  playWebTone([220, 185], [0.09, 0.14], 'triangle', 0.16);
}

async function loadNative(slot: 'success' | 'fail'): Promise<Audio.Sound | null> {
  const cached = slot === 'success' ? successSound : failSound;
  if (cached) {
    try {
      const status = await cached.getStatusAsync();
      if (status.isLoaded) return cached;
    } catch {
      if (slot === 'success') successSound = null;
      else failSound = null;
    }
  }
  if (loading[slot]) return loading[slot]!;
  loading[slot] = (async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
      });
      const asset = slot === 'success' ? REGISTER_SOUND_SUCCESS : REGISTER_SOUND_FAIL;
      const { sound } = await Audio.Sound.createAsync(asset, {
        volume: VOLUME,
        shouldPlay: false,
      });
      registerExpoSound(sound);
      if (slot === 'success') successSound = sound;
      else failSound = sound;
      return sound;
    } catch {
      return null;
    } finally {
      delete loading[slot];
    }
  })();
  return loading[slot]!;
}

async function replay(sound: Audio.Sound | null) {
  if (!sound) return;
  try {
    await sound.replayAsync();
  } catch {
    try {
      await sound.playFromPositionAsync(0);
    } catch {
      /* ignore */
    }
  }
}

function hapticSuccess() {
  uiImpactSuccess();
  if (Platform.OS === 'android') {
    try {
      Vibration.vibrate([0, 28, 40, 32]);
    } catch {
      /* ignore */
    }
  } else if (Platform.OS === 'ios') {
    try {
      Vibration.vibrate(48);
    } catch {
      /* ignore */
    }
  }
}

function hapticFail() {
  uiImpactLight();
  if (Platform.OS === 'android') {
    try {
      Vibration.vibrate(36);
    } catch {
      /* ignore */
    }
  } else if (Platform.OS === 'ios') {
    try {
      Vibration.vibrate(22);
    } catch {
      /* ignore */
    }
  }
}

export async function playRegisterStepSuccessFeedback(): Promise<void> {
  hapticSuccess();
  if (Platform.OS === 'web') {
    playWebSuccess();
    return;
  }
  await replay(await loadNative('success'));
}

export async function playRegisterStepFailFeedback(): Promise<void> {
  hapticFail();
  if (Platform.OS === 'web') {
    playWebFail();
    return;
  }
  await replay(await loadNative('fail'));
}
