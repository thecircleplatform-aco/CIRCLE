import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

type Props = {
  levels: number[];
  barCount?: number;
  /** 0–1 fraction of bars shown as “played” (playback). Omit for live recording (all active). */
  progress?: number;
  height?: number;
  /** Bar tint for incoming vs outgoing bubbles */
  variant?: 'incoming' | 'outgoing';
};

export function WaveformVisualizer({
  levels,
  barCount = 28,
  progress,
  height = 34,
  variant = 'incoming',
}: Props) {
  const bars = useMemo(() => {
    const out: number[] = [];
    if (!levels.length) {
      for (let i = 0; i < barCount; i++) out.push(0.08);
      return out;
    }
    for (let i = 0; i < barCount; i++) {
      const t = barCount <= 1 ? 0 : i / (barCount - 1);
      const idx = Math.min(levels.length - 1, Math.max(0, Math.floor(t * (levels.length - 1))));
      out.push(levels[idx] ?? 0.1);
    }
    return out;
  }, [levels, barCount]);

  const prog = progress == null ? null : Math.max(0, Math.min(1, progress));

  return (
    <View style={[styles.wrap, { height }]}>
      {bars.map((h, i) => {
        const minH = 3;
        const maxH = height - 4;
        const barH = minH + h * maxH;
        const played = prog != null && (i + 0.5) / barCount <= prog;
        const idleStyle = variant === 'outgoing' ? styles.barIdleOutgoing : styles.barIdle;
        const playedStyle = variant === 'outgoing' ? styles.barPlayedOutgoing : styles.barPlayed;
        return (
          <View
            key={i}
            style={[
              styles.bar,
              { height: barH },
              played ? playedStyle : idleStyle,
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    gap: 2,
    minWidth: 0,
    paddingHorizontal: 2,
  },
  bar: {
    flex: 1,
    maxWidth: 5,
    borderRadius: 2,
  },
  barIdle: {
    backgroundColor: 'rgba(15, 23, 42, 0.14)',
  },
  barPlayed: {
    backgroundColor: '#22D3EE',
  },
  barIdleOutgoing: {
    backgroundColor: 'rgba(255, 255, 255, 0.38)',
  },
  barPlayedOutgoing: {
    backgroundColor: '#22D3EE',
  },
});
