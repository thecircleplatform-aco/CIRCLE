import type { ShellTheme } from './shellTheme';

/** Circle brand blue — matches `shellTheme` BRAND (#229ED9). */
const BRAND_RGB = '34, 158, 217';

function brandAccentAlpha(alpha: number): string {
  return `rgba(${BRAND_RGB}, ${alpha})`;
}

export const VOICE_BUBBLE_LAYOUT = {
  minBubbleWidth: 220,
  playSize: 44,
  waveHeight: 32,
} as const;

export type VoiceBubbleChrome = {
  playDisc: string;
  playIcon: string;
  wavePlayed: string;
  waveIdle: string;
  meta: string;
  readTick: string;
  receiptDot: string;
};

/** Telegram-style layout; colors from ShellTheme / chat tokens (brand blue). */
export function voiceBubbleChromeFromTheme(
  theme: ShellTheme,
  tone: 'incoming' | 'outgoing'
): VoiceBubbleChrome {
  if (tone === 'outgoing') {
    const onDark = theme.mode === 'dark';
    return {
      playDisc: theme.accent,
      playIcon: theme.accentFg,
      wavePlayed: onDark ? theme.chatBubbleTextOutgoing : theme.chatMetaOutgoing,
      waveIdle: onDark ? brandAccentAlpha(0.48) : brandAccentAlpha(0.32),
      meta: theme.chatMetaOutgoing,
      readTick: theme.chatReadTick,
      receiptDot: theme.accent,
    };
  }
  return {
    playDisc: theme.accent,
    playIcon: theme.accentFg,
    wavePlayed: theme.accent,
    waveIdle: theme.mode === 'dark' ? brandAccentAlpha(0.42) : brandAccentAlpha(0.28),
    meta: theme.chatMetaIncoming,
    readTick: theme.chatReadTick,
    receiptDot: theme.accent,
  };
}
