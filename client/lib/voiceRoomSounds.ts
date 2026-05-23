import { Platform } from 'react-native';

let lastChimeAt = 0;

/** Tiny join/leave chime — gated by caller (prefs). Web only uses Web Audio beep. */
export function playVoiceRoomChime(kind: 'join' | 'leave'): void {
  const now = Date.now();
  if (now - lastChimeAt < 400) return;
  lastChimeAt = now;
  if (Platform.OS === 'web' && typeof window !== 'undefined') {
    try {
      const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      const ctx = new Ctx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.frequency.value = kind === 'join' ? 880 : 440;
      gain.gain.value = 0.06;
      osc.start();
      osc.stop(ctx.currentTime + 0.12);
      void ctx.close();
    } catch {
      /* ignore */
    }
  }
}
