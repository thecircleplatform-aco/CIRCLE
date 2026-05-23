import React, { useEffect, useMemo } from 'react';
import { StyleSheet, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

function GridLineV({
  index,
  phase,
  leftPct,
  color,
}: {
  index: number;
  phase: SharedValue<number>;
  leftPct: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: 0.38 + 0.42 * Math.sin(phase.value + index * 0.48),
  }));
  return (
    <Animated.View
      style={[lineStyles.gridLineV, { left: `${leftPct}%`, backgroundColor: color }, style]}
    />
  );
}

function GridLineH({
  index,
  phase,
  topPct,
  color,
}: {
  index: number;
  phase: SharedValue<number>;
  topPct: number;
  color: string;
}) {
  const style = useAnimatedStyle(() => ({
    opacity: 0.35 + 0.4 * Math.sin(phase.value * 1.05 + index * 0.42 + 1.2),
  }));
  return (
    <Animated.View
      style={[lineStyles.gridLineH, { top: `${topPct}%`, backgroundColor: color }, style]}
    />
  );
}

/**
 * Full-screen background grid for auth screens — slow phase drift and per-line opacity pulse.
 */
export function AnimatedAuthGrid() {
  const { width, height } = useWindowDimensions();
  const phase = useSharedValue(0);

  useEffect(() => {
    phase.value = withRepeat(
      withTiming(2 * Math.PI, { duration: 16000, easing: Easing.linear }),
      -1,
      false
    );
  }, [phase]);

  const grid = useMemo(() => {
    const cols = Math.max(6, Math.floor(width / 56));
    const rows = Math.max(10, Math.floor(height / 56));
    return { cols, rows };
  }, [height, width]);

  const layerMotion = useAnimatedStyle(() => ({
    transform: [
      { translateX: 5 * Math.sin(phase.value * 0.14) },
      { translateY: 4 * Math.cos(phase.value * 0.11) },
    ],
  }));

  const glowA = useAnimatedStyle(() => ({
    opacity: 0.16 + 0.1 * Math.sin(phase.value * 0.53 + 0.2),
    transform: [{ translateX: 28 * Math.sin(phase.value * 0.16) }, { translateY: 18 * Math.cos(phase.value * 0.13) }],
  }));

  const glowB = useAnimatedStyle(() => ({
    opacity: 0.14 + 0.08 * Math.cos(phase.value * 0.47 + 1.1),
    transform: [{ translateX: -24 * Math.sin(phase.value * 0.17) }, { translateY: -16 * Math.cos(phase.value * 0.12) }],
  }));

  const glowC = useAnimatedStyle(() => ({
    opacity: 0.12 + 0.08 * Math.sin(phase.value * 0.58 + 2.4),
    transform: [{ translateX: 16 * Math.cos(phase.value * 0.14) }, { translateY: -22 * Math.sin(phase.value * 0.15) }],
  }));

  const colPositions = useMemo(
    () => Array.from({ length: grid.cols }, (_, i) => (i / Math.max(1, grid.cols - 1)) * 100),
    [grid.cols]
  );
  const rowPositions = useMemo(
    () => Array.from({ length: grid.rows }, (_, i) => (i / Math.max(1, grid.rows - 1)) * 100),
    [grid.rows]
  );

  /** Restrained cyan + slate grid (aligned with app primary) — reads enterprise, not “startup rainbow”. */
  const verticalPalette = useMemo(
    () => [
      'rgba(34,158,217,0.14)',
      'rgba(100,116,139,0.12)',
      'rgba(34,158,217,0.1)',
      'rgba(148,163,184,0.1)',
    ],
    []
  );
  const horizontalPalette = useMemo(
    () => [
      'rgba(148,163,184,0.11)',
      'rgba(34,158,217,0.12)',
      'rgba(71,85,105,0.1)',
      'rgba(34,158,217,0.09)',
    ],
    []
  );

  return (
    <Animated.View style={[StyleSheet.absoluteFillObject, layerMotion, { pointerEvents: 'none' }]}>
      <Animated.View style={[lineStyles.glowOrbA, glowA]} />
      <Animated.View style={[lineStyles.glowOrbB, glowB]} />
      <Animated.View style={[lineStyles.glowOrbC, glowC]} />
      {colPositions.map((leftPct, i) => (
        <GridLineV
          key={`v-${i}`}
          index={i}
          phase={phase}
          leftPct={leftPct}
          color={verticalPalette[i % verticalPalette.length]}
        />
      ))}
      {rowPositions.map((topPct, i) => (
        <GridLineH
          key={`h-${i}`}
          index={i}
          phase={phase}
          topPct={topPct}
          color={horizontalPalette[i % horizontalPalette.length]}
        />
      ))}
    </Animated.View>
  );
}

const lineStyles = StyleSheet.create({
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1.2,
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1.2,
  },
  glowOrbA: {
    position: 'absolute',
    width: 280,
    height: 280,
    borderRadius: 140,
    backgroundColor: 'rgba(34,158,217,0.22)',
    top: -44,
    left: -64,
  },
  glowOrbB: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(100,116,139,0.18)',
    bottom: -86,
    right: -72,
  },
  glowOrbC: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(34,158,217,0.14)',
    top: '36%',
    right: '-18%',
  },
});
