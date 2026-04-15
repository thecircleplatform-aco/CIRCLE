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
}: {
  index: number;
  phase: SharedValue<number>;
  leftPct: number;
}) {
  const style = useAnimatedStyle(() => ({
    left: `${leftPct}%`,
    opacity: 0.38 + 0.42 * Math.sin(phase.value + index * 0.48),
  }));
  return <Animated.View style={[lineStyles.gridLineV, style]} />;
}

function GridLineH({
  index,
  phase,
  topPct,
}: {
  index: number;
  phase: SharedValue<number>;
  topPct: number;
}) {
  const style = useAnimatedStyle(() => ({
    top: `${topPct}%`,
    opacity: 0.35 + 0.4 * Math.sin(phase.value * 1.05 + index * 0.42 + 1.2),
  }));
  return <Animated.View style={[lineStyles.gridLineH, style]} />;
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

  const colPositions = useMemo(
    () => Array.from({ length: grid.cols }, (_, i) => (i / Math.max(1, grid.cols - 1)) * 100),
    [grid.cols]
  );
  const rowPositions = useMemo(
    () => Array.from({ length: grid.rows }, (_, i) => (i / Math.max(1, grid.rows - 1)) * 100),
    [grid.rows]
  );

  return (
    <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFillObject, layerMotion]}>
      {colPositions.map((leftPct, i) => (
        <GridLineV key={`v-${i}`} index={i} phase={phase} leftPct={leftPct} />
      ))}
      {rowPositions.map((topPct, i) => (
        <GridLineH key={`h-${i}`} index={i} phase={phase} topPct={topPct} />
      ))}
    </Animated.View>
  );
}

const lineStyles = StyleSheet.create({
  gridLineV: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1,
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  gridLineH: {
    position: 'absolute',
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.05)',
  },
});
