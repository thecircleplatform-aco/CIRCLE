import { Audio } from 'expo-av';
import { Platform, Vibration } from 'react-native';

import {
  CHAT_SOUND_RECEIVE,
  CHAT_SOUND_SEND,
  CHAT_SOUND_VOLUME,
} from '../src/chat-kit/feedback/chatMessageSounds';
import { uiImpactLight, uiImpactSuccess } from './haptics';
import { registerExpoSound } from './safeExpoAudio';

type SoundSlot = 'send' | 'receive';

let sendSound: Audio.Sound | null = null;
let receiveSound: Audio.Sound | null = null;
let loading: Partial<Record<SoundSlot, Promise<Audio.Sound | null>>> = {};

type WebCtx = { ctx: AudioContext; master: GainNode };
let webCtx: WebCtx | null = null;

function getWebCtx(): WebCtx | null {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return null;
  const Ctor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return null;
  if (!webCtx) {
    const ctx = new Ctor();
    const master = ctx.createGain();
    master.gain.value = 0.42;
    master.connect(ctx.destination);
    webCtx = { ctx, master };
  }
  if (webCtx.ctx.state === 'suspended') {
    void webCtx.ctx.resume();
  }
  return webCtx;
}

/** Telegram-style soft send tick — quiet sine blip, not a gunshot pop. */
function playWebSendTick() {
  const pack = getWebCtx();
  if (!pack) return;
  const { ctx, master } = pack;
  const now = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = 'sine';
  osc.frequency.setValueAtTime(520, now);
  osc.frequency.exponentialRampToValueAtTime(380, now + 0.04);
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(0.07, now + 0.006);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.05);
  osc.connect(gain);
  gain.connect(master);
  osc.start(now);
  osc.stop(now + 0.055);
}

/** Soft incoming chime — two quiet notes. */
function playWebReceiveChime() {
  const pack = getWebCtx();
  if (!pack) return;
  const { ctx, master } = pack;
  const now = ctx.currentTime;
  const notes = [
    { freq: 587, start: 0, dur: 0.07, peak: 0.05 },
    { freq: 740, start: 0.055, dur: 0.09, peak: 0.045 },
  ];
  for (const n of notes) {
    const t0 = now + n.start;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(n.freq, t0);
    gain.gain.setValueAtTime(0.0001, t0);
    gain.gain.exponentialRampToValueAtTime(n.peak, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + n.dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + n.dur + 0.01);
  }
}

async function playWebSlot(slot: SoundSlot): Promise<void> {
  if (slot === 'send') {
    playWebSendTick();
    return;
  }
  playWebReceiveChime();
}

async function loadChatSound(slot: SoundSlot): Promise<Audio.Sound | null> {
  if (Platform.OS === 'web') return null;
  const cached = slot === 'send' ? sendSound : receiveSound;
  if (cached) {
    try {
      const status = await cached.getStatusAsync();
      if (status.isLoaded) return cached;
    } catch {
      if (slot === 'send') sendSound = null;
      else receiveSound = null;
    }
  }
  if (loading[slot]) return loading[slot]!;
  loading[slot] = (async () => {
    try {
      await Audio.setAudioModeAsync({
        playsInSilentModeIOS: true,
        shouldDuckAndroid: true,
      });
      const asset = slot === 'send' ? CHAT_SOUND_SEND : CHAT_SOUND_RECEIVE;
      const { sound } = await Audio.Sound.createAsync(asset, {
        volume: slot === 'send' ? CHAT_SOUND_VOLUME * 0.65 : CHAT_SOUND_VOLUME,
        shouldPlay: false,
      });
      registerExpoSound(sound);
      if (slot === 'send') sendSound = sound;
      else receiveSound = sound;
      return sound;
    } catch {
      return null;
    } finally {
      delete loading[slot];
    }
  })();
  return loading[slot]!;
}

async function playSlot(slot: SoundSlot, haptic: 'send' | 'receive'): Promise<void> {
  if (haptic === 'send') {
    uiImpactSuccess();
    if (Platform.OS === 'android') {
      try {
        Vibration.vibrate(28);
      } catch {
        /* ignore */
      }
    } else if (Platform.OS === 'ios') {
      try {
        Vibration.vibrate(36);
      } catch {
        /* ignore */
      }
    }
  } else {
    uiImpactLight();
    if (Platform.OS === 'android') {
      try {
        Vibration.vibrate(18);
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

  if (Platform.OS === 'web') {
    await playWebSlot(slot);
    return;
  }

  const sound = await loadChatSound(slot);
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

/** Warm receive WAV on native; web uses synthesized ticks. */
export function preloadChatMessageSounds(): void {
  if (Platform.OS === 'web') return;
  void loadChatSound('send');
  void loadChatSound('receive');
}

export function playChatMessageSendFeedback(): Promise<void> {
  return playSlot('send', 'send');
}

export function playChatMessageReceiveFeedback(): Promise<void> {
  return playSlot('receive', 'receive');
}
