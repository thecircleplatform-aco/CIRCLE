import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  Easing,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import { androidFabricReanimatedSafe } from '../../lib/webVisualSafe';
import type { ExploreActivityWindow } from './exploreActiveWithin24h';

const TIMER_RED = '#e11d48';
const FLIP_MS = 380;

function pad2(n: number) {
  return String(Math.max(0, Math.min(99, n))).padStart(2, '0');
}

/** Ms until local midnight (24h personal-chat activity window). */
export function msUntilLocalMidnight(now = Date.now()): number {
  const d = new Date(now);
  const end = new Date(d);
  end.setHours(24, 0, 0, 0);
  return Math.max(0, end.getTime() - now);
}

/** Ms until end of calendar week (Sunday 24:00 local). */
export function msUntilCalendarWeekEnd(now = Date.now()): number {
  const d = new Date(now);
  const day = d.getDay();
  const daysToAdd = day === 0 ? 0 : 7 - day;
  const end = new Date(d.getFullYear(), d.getMonth(), d.getDate() + daysToAdd);
  end.setHours(24, 0, 0, 0);
  return Math.max(0, end.getTime() - now);
}

/** Ms until Jan 1 next year (calendar-year trending window). */
export function msUntilCalendarYearEnd(now = Date.now()): number {
  const d = new Date(now);
  const end = new Date(d.getFullYear() + 1, 0, 1);
  return Math.max(0, end.getTime() - now);
}

/** Ms until end of calendar month. */
export function msUntilCalendarMonthEnd(now = Date.now()): number {
  const d = new Date(now);
  const end = new Date(d.getFullYear(), d.getMonth() + 1, 1);
  return Math.max(0, end.getTime() - now);
}

function splitDhms(totalMs: number) {
  const totalSec = Math.floor(totalMs / 1000);
  return {
    d: Math.floor(totalSec / 86400),
    h: Math.floor((totalSec % 86400) / 3600),
    m: Math.floor((totalSec % 3600) / 60),
    s: totalSec % 60,
  };
}

function splitHms(totalMs: number) {
  const totalSec = Math.floor(totalMs / 1000);
  return {
    h: Math.floor(totalSec / 3600),
    m: Math.floor((totalSec % 3600) / 60),
    s: totalSec % 60,
  };
}

export function useCountdownToMidnight() {
  const [parts, setParts] = React.useState({ h: 0, m: 0, s: 0 });

  useEffect(() => {
    const tick = () => {
      setParts(splitHms(msUntilLocalMidnight()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, []);

  return parts;
}

function useCountdownParts(getRemainingMs: () => number) {
  const [parts, setParts] = React.useState({ d: 0, h: 0, m: 0, s: 0 });

  useEffect(() => {
    const tick = () => {
      setParts(splitDhms(getRemainingMs()));
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [getRemainingMs]);

  return parts;
}

function useCountdownToWeekEnd() {
  return useCountdownParts(msUntilCalendarWeekEnd);
}

function useCountdownToYearEnd() {
  return useCountdownParts(msUntilCalendarYearEnd);
}

function useCountdownToMonthEnd() {
  return useCountdownParts(msUntilCalendarMonthEnd);
}

/** Flip-calendar style digit (flaps down into place when value changes). */
function FlipCalendarBox({ value, compact }: { value: number; compact?: boolean }) {
  const nextDisplay = pad2(value);
  const [shown, setShown] = useState(nextDisplay);
  const flip = useSharedValue(1);
  const simple = androidFabricReanimatedSafe();
  const prevDisplay = useRef(nextDisplay);

  useEffect(() => {
    if (nextDisplay === prevDisplay.current) return;
    prevDisplay.current = nextDisplay;

    if (simple) {
      setShown(nextDisplay);
      return;
    }

    setShown(nextDisplay);
    flip.value = 0;
    flip.value = withTiming(1, {
      duration: FLIP_MS,
      easing: Easing.out(Easing.cubic),
    });
  }, [nextDisplay, flip, simple]);

  const flapStyle = useAnimatedStyle(() => {
    if (simple) return {};
    const deg = interpolate(flip.value, [0, 1], [90, 0]);
    const lift = interpolate(flip.value, [0, 1], [compact ? -4 : -5, 0]);
    return {
      opacity: interpolate(flip.value, [0, 0.2, 1], [0, 1, 1]),
      transform: [
        { perspective: 520 },
        { translateY: lift },
        { rotateX: `${deg}deg` },
      ],
    };
  });

  const display = shown;

  return (
    <View style={[styles.flipShell, compact && styles.flipShellCompact]}>
      <View style={[styles.box, compact && styles.boxCompact]}>
        <View style={styles.flipTopShade} pointerEvents="none" />
        <View style={styles.flipHinge} pointerEvents="none" />
        <View style={styles.flipBottomShade} pointerEvents="none" />
        {simple ? (
          <Text style={[styles.boxDigit, compact && styles.boxDigitCompact]}>{display}</Text>
        ) : (
          <Animated.View style={[styles.flipFace, flapStyle]}>
            <Text style={[styles.boxDigit, compact && styles.boxDigitCompact]}>{display}</Text>
          </Animated.View>
        )}
      </View>
    </View>
  );
}

function LabeledTimerUnit({
  label,
  value,
  compact,
}: {
  label: string;
  value: number;
  compact?: boolean;
}) {
  const { theme } = useShellTheme();
  return (
    <View style={[styles.labeledUnit, compact && styles.labeledUnitCompact]}>
      <Text style={[styles.unitLabel, { color: theme.textMuted }]}>{label}</Text>
      <FlipCalendarBox value={value} compact={compact} />
    </View>
  );
}

/** Compact red boxed H : M : S (flash-sale style). */
export function SaleStyleCountdown() {
  const { theme } = useShellTheme();
  const { h, m, s } = useCountdownToMidnight();
  const colonColor = theme.mode === 'dark' ? '#f8fafc' : '#0f172a';

  return (
    <View style={styles.row}>
      <FlipCalendarBox value={h} />
      <Text style={[styles.colon, { color: colonColor }]}>:</Text>
      <FlipCalendarBox value={m} />
      <Text style={[styles.colon, { color: colonColor }]}>:</Text>
      <FlipCalendarBox value={s} />
    </View>
  );
}

function SaleStyleDhmsCountdown({ useParts }: { useParts: () => { d: number; h: number; m: number; s: number } }) {
  const { d, h, m, s } = useParts();

  return (
    <View style={styles.labeledRowCompact}>
      <LabeledTimerUnit label="d" value={d} compact />
      <LabeledTimerUnit label="h" value={h} compact />
      <LabeledTimerUnit label="m" value={m} compact />
      <LabeledTimerUnit label="s" value={s} compact />
    </View>
  );
}

/** Live d / h / m / s — labels above, flip-calendar digits (week window). */
export function SaleStyleWeekCountdown() {
  return <SaleStyleDhmsCountdown useParts={useCountdownToWeekEnd} />;
}

export function ActivityWindowCountdown({ window }: { window: ExploreActivityWindow }) {
  if (window === '24h') return <SaleStyleCountdown />;
  if (window === '7d') return <SaleStyleWeekCountdown />;
  if (window === '30d') return <SaleStyleDhmsCountdown useParts={useCountdownToMonthEnd} />;
  if (window === 'year') return <SaleStyleDhmsCountdown useParts={useCountdownToYearEnd} />;
  return null;
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  labeledRowCompact: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 3,
    flexShrink: 0,
  },
  labeledUnit: {
    alignItems: 'center',
    gap: 3,
  },
  labeledUnitCompact: {
    gap: 2,
  },
  unitLabel: {
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.35,
    textTransform: 'lowercase',
  },
  flipShell: {
    borderRadius: 6,
    overflow: 'hidden',
  },
  flipShellCompact: {
    borderRadius: 5,
  },
  box: {
    minWidth: 34,
    paddingHorizontal: 6,
    paddingVertical: 5,
    borderRadius: 6,
    backgroundColor: TIMER_RED,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    position: 'relative',
  },
  boxCompact: {
    minWidth: 26,
    paddingHorizontal: 4,
    paddingVertical: 3,
    borderRadius: 5,
  },
  flipFace: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  flipHinge: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: '50%',
    marginTop: -StyleSheet.hairlineWidth,
    height: StyleSheet.hairlineWidth,
    backgroundColor: 'rgba(0,0,0,0.28)',
    zIndex: 2,
  },
  flipTopShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: '50%',
    backgroundColor: 'rgba(255,255,255,0.1)',
    zIndex: 1,
  },
  flipBottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: '50%',
    backgroundColor: 'rgba(0,0,0,0.14)',
    zIndex: 1,
  },
  boxDigit: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '800',
    fontVariant: ['tabular-nums'],
    zIndex: 3,
  },
  boxDigitCompact: {
    fontSize: 12,
  },
  colon: {
    fontSize: 14,
    fontWeight: '800',
    marginBottom: 1,
  },
});
