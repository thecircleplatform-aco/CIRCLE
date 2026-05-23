import { Audio } from 'expo-av';
import { Platform, Vibration } from 'react-native';

import { uiImpactLight, uiImpactSuccess } from './haptics';
import { registerExpoSound } from './safeExpoAudio';

type SoundSlot = 'send' | 'receive';

let sendSound: Audio.Sound | null = null;
let receiveSound: Audio.Sound | null = null;
let loading: Partial<Record<SoundSlot, Promise<Audio.Sound | null>>> = {};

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
      const asset =
        slot === 'send'
          ? // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('../assets/sounds/send.wav')
          : // eslint-disable-next-line @typescript-eslint/no-require-imports
            require('../assets/sounds/receive.wav');
      const { sound } = await Audio.Sound.createAsync(asset, { volume: 0.88, shouldPlay: false });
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
        Vibration.vibrate([0, 38, 50, 42]);
      } catch {
        /* ignore */
      }
    } else if (Platform.OS === 'ios') {
      try {
        Vibration.vibrate(60);
      } catch {
        /* ignore */
      }
    }
  } else {
    uiImpactLight();
    if (Platform.OS === 'android') {
      try {
        Vibration.vibrate(28);
      } catch {
        /* ignore */
      }
    } else if (Platform.OS === 'ios') {
      try {
        Vibration.vibrate(35);
      } catch {
        /* ignore */
      }
    }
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

export function playChatMessageSendFeedback(): Promise<void> {
  return playSlot('send', 'send');
}

export function playChatMessageReceiveFeedback(): Promise<void> {
  return playSlot('receive', 'receive');
}
