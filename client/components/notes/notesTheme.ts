import type { ShellTheme } from '../../lib/shellTheme';

export function notesPalette(theme: ShellTheme, dark: boolean) {
  return {
    bg: dark ? theme.bg : '#ffffff',
    card: dark ? theme.surface2 : '#ffffff',
    cardMuted: dark ? 'rgba(30, 41, 59, 0.6)' : 'rgba(255,255,255,0.92)',
    text: dark ? '#f8fafc' : '#0f172a',
    muted: dark ? '#94a3b8' : '#64748b',
    border: dark ? 'rgba(148, 163, 184, 0.2)' : 'rgba(14, 116, 178, 0.12)',
    accent: theme.accent,
    accentSoft: theme.accentSoft,
    gradientTop: dark ? 'rgba(15, 23, 42, 0.95)' : 'rgba(255, 255, 255, 0.98)',
    moodChip: dark ? 'rgba(56, 189, 248, 0.15)' : 'rgba(2, 132, 199, 0.08)',
  };
}

export function formatNoteTime(ts: number): string {
  const sec = Math.floor((Date.now() - ts) / 1000);
  if (sec < 60) return 'now';
  const min = Math.floor(sec / 60);
  if (min < 60) return `${min}m`;
  const hr = Math.floor(min / 60);
  if (hr < 24) return `${hr}h`;
  const day = Math.floor(hr / 24);
  if (day < 7) return `${day}d`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}
