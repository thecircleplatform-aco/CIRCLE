import React, { useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { androidFabricReanimatedSafe } from '../../lib/webVisualSafe';

function pad2(n: number) {
  return String(Math.max(0, Math.min(99, n))).padStart(2, '0');
}

/** Ms until local midnight (24h activity window reset). */
export function msUntilLocalMidnight(now = Date.now()): number {
  const d = new Date(now);
  const end = new Date(d);
  end.setHours(24, 0, 0, 0);
  return Math.max(0, end.getTime() - now);
}

export function useCountdownToMidnight() {
  const [parts, setParts] = useState({ h: 0, m: 0, s: 0 });

  useEffect(() => {
    const tick = () => {
      const totalSec = Math.floor(msUntilLocalMidnight() / 1000);
      setParts({
        h: Math.floor(totalSec / 3600),
        m: Math.floor((totalSec % 3600) / 60),
        s: totalSec % 60,
      });
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return parts;
}

function FlipUnit({
  value,
  label,
  accent,
  surface,
  text,
  muted,
}: {
  value: number;
  label: string;
  accent: string;
  surface: string;
  text: string;
  muted: string;
}) {
  const display = pad2(value);
  const prev = React.useRef(display);
  const flip = useSharedValue(1);
  const simple = androidFabricReanimatedSafe();

  useEffect(() => {
    if (prev.current === display) return;
    prev.current = display;
    flip.value = 0;
    flip.value = withTiming(1, { duration: 340, easing: Easing.out(Easing.cubic) });
  }, [display, flip]);

  const digitStyle = useAnimatedStyle(() => {
    if (simple) return { opacity: 1 };
    return {
      opacity: interpolate(flip.value, [0, 0.35, 1], [0, 0.85, 1]),
      transform: [
        { perspective: 800 },
        { rotateX: `${interpolate(flip.value, [0, 1], [-88, 0])}deg` },
        { translateY: interpolate(flip.value, [0, 1], [6, 0]) },
      ],
    };
  });

  const boxStyle = [
    styles.digit,
    { backgroundColor: surface, color: text, borderColor: `${accent}33` },
  ];

  return (
    <View style={styles.unit}>
      {simple ? (
        <Text style={boxStyle}>{display}</Text>
      ) : (
        <Animated.Text style={[...boxStyle, digitStyle]}>{display}</Animated.Text>
      )}
      <Text style={[styles.unitLabel, { color: muted }]}>{label}</Text>
    </View>
  );
}

type Props = {
  title: string;
  subtitle: string;
};

/** Flip-style H : M : S countdown until the 24h window resets (local midnight). */
export default function ExploreFlipCountdown24h({ title, subtitle }: Props) {
  const { theme } = useShellTheme();
  const { h, m, s } = useCountdownToMidnight();
  const dark = theme.mode === 'dark';

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: dark ? theme.surface2 : theme.surface,
          borderColor: theme.borderSubtle,
        },
      ]}
    >
      <View style={styles.textCol}>
        <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
        <Text style={[styles.sub, { color: theme.textMuted }]}>{subtitle}</Text>
      </View>
      <View style={styles.clockRow}>
        <FlipUnit
          value={h}
          label="HRS"
          accent={theme.accent}
          surface={dark ? '#0f172a' : '#f8fafc'}
          text={theme.text}
          muted={theme.textMuted}
        />
        <Text style={[styles.sep, { color: theme.textMuted }]}>:</Text>
        <FlipUnit
          value={m}
          label="MIN"
          accent={theme.accent}
          surface={dark ? '#0f172a' : '#f8fafc'}
          text={theme.text}
          muted={theme.textMuted}
        />
        <Text style={[styles.sep, { color: theme.textMuted }]}>:</Text>
        <FlipUnit
          value={s}
          label="SEC"
          accent={theme.accent}
          surface={dark ? '#0f172a' : '#f8fafc'}
          text={theme.text}
          muted={theme.textMuted}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: 18,
    borderWidth: StyleSheet.hairlineWidth,
    paddingHorizontal: 16,
    paddingVertical: 14,
    gap: 12,
    ...Platform.select({
      ios: {
        shadowColor: '#0f172a',
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.06,
        shadowRadius: 12,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  textCol: { gap: 4 },
  title: { fontSize: 16, fontWeight: '800', letterSpacing: -0.25 },
  sub: { fontSize: 12, fontWeight: '500', lineHeight: 17 },
  clockRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  unit: { alignItems: 'center', gap: 4 },
  digit: {
    minWidth: 52,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    fontSize: 26,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    textAlign: 'center',
    overflow: 'hidden',
  },
  unitLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 1.1,
  },
  sep: {
    fontSize: 22,
    fontWeight: '800',
    marginBottom: 14,
  },
});
