import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';

export const MESSAGE_DELETE_DUST_MS = 920;

type Props = {
  active: boolean;
  /** Changes when a new dissolve should run (e.g. messageId + phase). */
  animationKey: string;
  measuredWidth: number;
  measuredHeight: number;
  direction?: 'ltr' | 'rtl';
  onComplete?: () => void;
  children: React.ReactNode;
  durationMs?: number;
  darkMode?: boolean;
};

type Particle = {
  key: number;
  px: number;
  py: number;
  size: number;
  driftY: number;
  phase: number;
};

function DustParticle({
  particle,
  progress,
  width,
  height,
  direction,
  darkMode,
}: {
  particle: Particle;
  progress: SharedValue<number>;
  width: number;
  height: number;
  direction: 'ltr' | 'rtl';
  darkMode: boolean;
}) {
  const style = useAnimatedStyle(() => {
    const sweep = progress.value;
    const w = Math.max(width, 48);
    const edge = direction === 'ltr' ? sweep * w : (1 - sweep) * w;
    const localX = particle.px * w;
    const band = Math.max(24, w * 0.2);
    const dist = Math.abs(localX - edge);
    const life = dist <= band ? Math.max(0, 1 - dist / band) : 0;
    const born = Math.max(0, sweep - particle.phase);
    const opacity = life * Math.min(1, born * 2.2);
    const y = particle.py * Math.max(height, 32) + born * particle.driftY;
    return {
      opacity,
      transform: [
        { translateX: localX },
        { translateY: y },
        { scale: 0.8 + life * 0.7 },
      ],
    };
  }, [width, height, direction]);

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        styles.particle,
        {
          width: particle.size,
          height: particle.size,
          borderRadius: particle.size,
          backgroundColor: darkMode ? 'rgba(203,213,225,0.9)' : 'rgba(71,85,105,0.86)',
        },
        style,
      ]}
    />
  );
}

/** Horizontal dust dissolve — full bubble crumbles away. */
export function MessageDeleteDustSweep({
  active,
  animationKey,
  measuredWidth,
  measuredHeight,
  direction = 'ltr',
  onComplete,
  children,
  durationMs = MESSAGE_DELETE_DUST_MS,
  darkMode = false,
}: Props) {
  const progress = useSharedValue(0);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const particles = useMemo<Particle[]>(
    () =>
      Array.from({ length: 48 }, (_, key) => ({
        key,
        px: Math.random(),
        py: Math.random(),
        size: 2 + Math.random() * 3.5,
        driftY: -8 - Math.random() * 18,
        phase: Math.random() * 0.2,
      })),
    [animationKey]
  );

  useEffect(() => {
    if (!active || measuredWidth < 1 || !animationKey) {
      progress.value = 0;
      return;
    }

    progress.value = 0;
    progress.value = withTiming(
      1,
      { duration: durationMs, easing: Easing.out(Easing.cubic) },
      (finished) => {
        if (finished) {
          runOnJS(() => {
            onCompleteRef.current?.();
          })();
        }
      }
    );
  }, [active, animationKey, measuredWidth, durationMs, progress]);

  const clipStyle = useAnimatedStyle(() => {
    const p = progress.value;
    const w = Math.max(measuredWidth, 1);
    const remainW = Math.max(0, (1 - p) * w);
    const fade = Math.max(0, 1 - p * 0.98);
    return {
      width: remainW,
      opacity: fade,
      alignSelf: direction === 'rtl' ? 'flex-end' : 'flex-start',
      overflow: 'hidden' as const,
    };
  }, [measuredWidth, direction]);

  if (!active || measuredWidth < 1) return null;

  return (
    <View
      style={[styles.host, { width: measuredWidth, height: measuredHeight }]}
      pointerEvents="none"
    >
      <Animated.View style={clipStyle}>{children}</Animated.View>
      <View style={styles.particleLayer} pointerEvents="none">
        {particles.map((p) => (
          <DustParticle
            key={p.key}
            particle={p}
            progress={progress}
            width={measuredWidth}
            height={measuredHeight}
            direction={direction}
            darkMode={darkMode}
          />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: {
    position: 'absolute',
    top: 0,
    left: 0,
    zIndex: 2,
    overflow: 'hidden',
  },
  particleLayer: {
    ...StyleSheet.absoluteFillObject,
    overflow: 'visible',
  },
  particle: {
    position: 'absolute',
    top: 0,
    left: 0,
  },
});
