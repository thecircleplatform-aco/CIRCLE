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
    left: `${leftPct}%`,
    opacity: 0.38 + 0.42 * Math.sin(phase.value + index * 0.48),
  }));
  return <Animated.View style={[lineStyles.gridLineV, { backgroundColor: color }, style]} />;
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
    top: `${topPct}%`,
    opacity: 0.35 + 0.4 * Math.sin(phase.value * 1.05 + index * 0.42 + 1.2),
  }));
  return <Animated.View style={[lineStyles.gridLineH, { backgroundColor: color }, style]} />;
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

  const verticalPalette = useMemo(
    () => ['rgba(88,178,255,0.2)', 'rgba(181,110,255,0.2)', 'rgba(78,233,170,0.18)', 'rgba(255,131,191,0.2)'],
    []
  );
  const horizontalPalette = useMemo(
    () => ['rgba(255,186,92,0.18)', 'rgba(95,203,255,0.16)', 'rgba(184,124,255,0.18)', 'rgba(124,255,212,0.16)'],
    []
  );

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, layerMotion]}>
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
    backgroundColor: 'rgba(124,92,255,0.45)',
    top: -44,
    left: -64,
  },
  glowOrbB: {
    position: 'absolute',
    width: 320,
    height: 320,
    borderRadius: 160,
    backgroundColor: 'rgba(73,191,255,0.38)',
    bottom: -86,
    right: -72,
  },
  glowOrbC: {
    position: 'absolute',
    width: 260,
    height: 260,
    borderRadius: 130,
    backgroundColor: 'rgba(255,126,180,0.32)',
    top: '36%',
    right: '-18%',
  },
});
