import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeOut,
  interpolate,
  useAnimatedStyle,
  useSharedValue,
  runOnJS,
  useAnimatedReaction,
  useFrameCallback,
  withRepeat,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Defs, Line, RadialGradient, Rect, Stop } from 'react-native-svg';

import CircleLogo from '../CircleLogo';
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import {
  ORBIT_LIVE_ROTATE_MS,
  ORBIT_NODE_COUNT,
  msUntilNextOrbitSlot,
  orbitTimeLabel,
  pickOrbitNodesForTime,
} from '../../lib/exploreOrbitTimeSlots';
import { navSelectionHaptic, uiImpactHeavy, uiImpactLight } from '../../lib/haptics';

const STAGE_H = 368;
const CENTER_SIZE = 92;
const NODE_SIZE = 58;
const NODE_SIZE_FEATURED = 68;

type StarSeed = {
  id: number;
  x: number;
  y: number;
  r: number;
  speed: number;
  phase: number;
  depth: number;
};

type Props = {
  /** Pool used to pick orbit faces — rotates by time of day and live interval. */
  candidates: DiscoverableDmUser[];
  matchPercent: (user: DiscoverableDmUser, index: number) => number;
  ringColors: string[];
  centerAvatarUrl?: string | null;
  centerLabel?: string;
  isUiZh?: boolean;
  /** When false, live rotation pauses (e.g. modal closed). */
  active?: boolean;
  /** Render drag hint under the stage (avoids a dead footer band inside the orbit). */
  hintPlacement?: 'inside' | 'below';
  onDisplayNodesChange?: (nodes: DiscoverableDmUser[]) => void;
  onPressNode?: (peerUserId: string) => void;
  onPressInNode?: (peerUserId: string) => void;
};

function fireDiveHaptic(entering: boolean) {
  if (entering) uiImpactHeavy();
  else uiImpactLight();
}

function clampWorklet(v: number, min: number, max: number) {
  'worklet';
  return Math.min(max, Math.max(min, v));
}

function buildStarSeeds(width: number, height: number, count = 52): StarSeed[] {
  const out: StarSeed[] = [];
  for (let i = 0; i < count; i += 1) {
    out.push({
      id: i,
      x: ((i * 97 + 41) % 1000) / 1000,
      y: ((i * 53 + 17) % 1000) / 1000,
      r: i % 4 === 0 ? 2 : i % 2 === 0 ? 1.3 : 0.85,
      speed: 0.35 + ((i * 7) % 10) / 10,
      phase: ((i * 11) % 100) / 100,
      depth: 0.4 + ((i * 3) % 7) / 10,
    });
  }
  return out;
}

type BubbleNodeProps = {
  size: number;
  ringColor: string;
  featured?: boolean;
  pct: number;
  node: DiscoverableDmUser;
  disabled?: boolean;
  onPress?: () => void;
  onPressIn?: () => void;
};

function SpaceBubbleNode({ size, ringColor, featured, pct, node, disabled, onPress, onPressIn }: BubbleNodeProps) {
  const glow = featured ? 22 : 16;
  const outer = size + glow;
  return (
    <Pressable disabled={disabled} onPress={onPress} onPressIn={onPressIn} style={[styles.node, { width: outer }]}>
      <View
        style={[
          styles.bubbleGlow,
          {
            width: outer,
            height: outer,
            borderRadius: outer / 2,
            backgroundColor: `${ringColor}22`,
            shadowColor: ringColor,
          },
          featured && styles.bubbleGlowFeatured,
        ]}
      />
      <View style={[styles.pctBadge, { backgroundColor: ringColor, shadowColor: ringColor }]}>
        <Text style={styles.pctText}>{pct}%</Text>
      </View>
      <View
        style={[
          styles.bubbleShell,
          {
            width: size,
            height: size,
            borderRadius: size / 2,
            borderColor: `${ringColor}cc`,
            shadowColor: ringColor,
          },
          featured && styles.bubbleShellFeatured,
        ]}
      >
        <View style={[styles.bubbleInner, { width: size - 10, height: size - 10, borderRadius: (size - 10) / 2 }]}>
          {node.avatarUrl ? (
            <Image
              source={{ uri: node.avatarUrl }}
              style={{ width: size - 10, height: size - 10, borderRadius: (size - 10) / 2 }}
            />
          ) : (
            <View style={[styles.avatarFallback, { borderRadius: (size - 10) / 2 }]}>
              <Text style={[styles.avatarFallbackText, { color: ringColor }]}>
                {(node.displayName || '?').slice(0, 1).toUpperCase()}
              </Text>
            </View>
          )}
        </View>
        {node.activeToday ? <View style={styles.liveDot} /> : null}
      </View>
      <Text numberOfLines={1} style={styles.nodeName}>
        {node.displayName.split(/\s+/)[0]}
      </Text>
    </Pressable>
  );
}

function FlyingStarfield({
  seeds,
  width,
  height,
  drift,
  zoom,
}: {
  seeds: StarSeed[];
  width: number;
  height: number;
  drift: Animated.SharedValue<number>;
  zoom: Animated.SharedValue<number>;
}) {
  return (
    <>
      {seeds.map((star) => (
        <FlyingStar key={star.id} star={star} width={width} height={height} drift={drift} zoom={zoom} />
      ))}
      <ShootingStar width={width} height={height} drift={drift} />
    </>
  );
}

function FlyingStar({
  star,
  width,
  height,
  drift,
  zoom,
}: {
  star: StarSeed;
  width: number;
  height: number;
  drift: Animated.SharedValue<number>;
  zoom: Animated.SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const d = drift.value;
    const rush = interpolate(zoom.value, [1, 2.2], [1, 3.2], Extrapolation.CLAMP);
    const travel = (star.x * width + d * star.speed * width * 2.2 * rush) % (width + 40);
    const y =
      star.y * height +
      Math.sin(d * Math.PI * 2 + star.phase * Math.PI * 2) * (12 + star.depth * 10) * rush;
    const twinkle = 0.2 + 0.65 * Math.abs(Math.sin(d * 10 * Math.PI + star.phase * 8));
    return {
      position: 'absolute',
      left: travel - star.r,
      top: y - star.r,
      width: star.r * 2,
      height: star.r * 2,
      borderRadius: star.r,
      backgroundColor: '#f8fafc',
      opacity: twinkle * (0.5 + star.depth * 0.5),
      transform: [{ scale: 0.8 + star.depth * 0.5 }],
    };
  });
  return <Animated.View style={style} pointerEvents="none" />;
}

function ShootingStar({
  width,
  height,
  drift,
}: {
  width: number;
  height: number;
  drift: Animated.SharedValue<number>;
}) {
  const style = useAnimatedStyle(() => {
    const phase = (drift.value * 3) % 1;
    const active = phase > 0.88 && phase < 0.96;
    const x = interpolate(phase, [0.88, 0.96], [-40, width + 40], Extrapolation.CLAMP);
    const y = height * (0.15 + (phase % 0.2) * 0.7);
    return {
      position: 'absolute',
      left: x,
      top: y,
      width: 56,
      height: 2,
      borderRadius: 1,
      backgroundColor: '#bae6fd',
      opacity: active ? 0.85 : 0,
      transform: [{ rotate: '-18deg' }],
    };
  });
  return <Animated.View style={style} pointerEvents="none" />;
}

function AnimatedOrbitBubble({
  index,
  total,
  cx,
  cy,
  orbitR,
  size,
  featured,
  userRotation,
  autoRotation,
  zoom,
  ringColor,
  pct,
  node,
  nodesDisabled,
  onPress,
  onPressIn,
}: {
  index: number;
  total: number;
  cx: number;
  cy: number;
  orbitR: number;
  size: number;
  featured: boolean;
  userRotation: Animated.SharedValue<number>;
  autoRotation: Animated.SharedValue<number>;
  zoom: Animated.SharedValue<number>;
  nodesDisabled: boolean;
  ringColor: string;
  pct: number;
  node: DiscoverableDmUser;
  onPress?: () => void;
  onPressIn?: () => void;
}) {
  const pad = featured ? 10 : 8;
  const style = useAnimatedStyle(() => {
    const step = (2 * Math.PI) / Math.max(total, 1);
    const a = -Math.PI / 2 + step * index + userRotation.value + autoRotation.value;
    const dive = zoom.value;
    const radius = orbitR * interpolate(dive, [1, 2.2], [1, 1.2], Extrapolation.CLAMP);
    const left = cx + Math.cos(a) * radius - size / 2 - pad;
    const top = cy + Math.sin(a) * radius - size / 2 - pad;
    return {
      position: 'absolute',
      left,
      top,
      opacity: interpolate(dive, [1, 1.7, 2.15], [1, 0.45, 0], Extrapolation.CLAMP),
      transform: [
        {
          scale: interpolate(dive, [1, 2.2], [1, 0.5], Extrapolation.CLAMP),
        },
      ],
    };
  });

  return (
    <Animated.View style={style}>
      <Animated.View entering={FadeIn.duration(420)} exiting={FadeOut.duration(300)}>
        <SpaceBubbleNode
          size={size}
          ringColor={ringColor}
          featured={featured}
          pct={pct}
          node={node}
          disabled={nodesDisabled}
          onPress={onPress}
          onPressIn={onPressIn}
        />
      </Animated.View>
    </Animated.View>
  );
}

export function ExploreAiMatchOrbit({
  candidates,
  matchPercent,
  ringColors,
  centerAvatarUrl,
  centerLabel = 'You',
  isUiZh = false,
  active = true,
  hintPlacement = 'inside',
  onDisplayNodesChange,
  onPressNode,
  onPressInNode,
}: Props) {
  const { width: winW } = useWindowDimensions();
  const stageW = Math.min(winW - 64, 360);
  const gradId = useMemo(() => `orbit-nebula-${Math.round(stageW)}`, [stageW]);
  const starSeeds = useMemo(() => buildStarSeeds(stageW, STAGE_H), [stageW]);

  const drift = useSharedValue(0);
  const userRotation = useSharedValue(0);
  const savedRotation = useSharedValue(0);
  const autoRotation = useSharedValue(0);
  const zoom = useSharedValue(1);
  const savedZoom = useSharedValue(1);
  const tiltX = useSharedValue(0);
  const tiltY = useSharedValue(0);
  const liveOffsetRef = useRef(0);
  const prevLineupIdsRef = useRef('');
  const [nodesDisabled, setNodesDisabled] = useState(false);
  const [timeLabel, setTimeLabel] = useState(() => orbitTimeLabel(isUiZh));
  const [displayNodes, setDisplayNodes] = useState<DiscoverableDmUser[]>(() =>
    pickOrbitNodesForTime(candidates, ORBIT_NODE_COUNT)
  );

  const refreshLineup = useCallback(
    (bumpLive = false) => {
      if (!candidates.length) {
        setDisplayNodes([]);
        return;
      }
      if (bumpLive) liveOffsetRef.current += 1;
      const next = pickOrbitNodesForTime(candidates, ORBIT_NODE_COUNT, Date.now(), liveOffsetRef.current);
      setTimeLabel(orbitTimeLabel(isUiZh));
      setDisplayNodes((prev) => {
        const prevIds = prev.map((u) => u.peerUserId).join('|');
        const nextIds = next.map((u) => u.peerUserId).join('|');
        return prevIds === nextIds ? prev : next;
      });
    },
    [candidates, isUiZh]
  );

  const layout = useMemo(() => {
    const cx = stageW / 2;
    const cy = STAGE_H / 2;
    const orbitR = Math.min(stageW, STAGE_H) * 0.32;
    return { cx, cy, orbitR, innerR: orbitR * 0.52, outerR: orbitR * 1.08 };
  }, [stageW]);

  useEffect(() => {
    drift.value = withRepeat(
      withTiming(1, { duration: 32000, easing: Easing.linear }),
      -1,
      false
    );
  }, [drift]);

  useFrameCallback((frame) => {
    'worklet';
    const dt = frame.timeSincePreviousFrame ?? 0;
    if (dt > 0) {
      autoRotation.value += (dt / 1000) * ((2 * Math.PI) / 80);
    }
  });

  useEffect(() => {
    refreshLineup(false);
  }, [refreshLineup]);

  useEffect(() => {
    onDisplayNodesChange?.(displayNodes);
  }, [displayNodes, onDisplayNodesChange]);

  useEffect(() => {
    const ids = displayNodes.map((u) => u.peerUserId).join('|');
    if (!prevLineupIdsRef.current) {
      prevLineupIdsRef.current = ids;
      return;
    }
    if (prevLineupIdsRef.current !== ids) {
      prevLineupIdsRef.current = ids;
      navSelectionHaptic();
    }
  }, [displayNodes]);

  useEffect(() => {
    if (!active || !candidates.length) return undefined;

    refreshLineup(false);
    const liveId = setInterval(() => refreshLineup(true), ORBIT_LIVE_ROTATE_MS);

    let slotId: ReturnType<typeof setInterval> | undefined;
    const slotTimeout = setTimeout(() => {
      refreshLineup(false);
      slotId = setInterval(() => refreshLineup(false), msUntilNextOrbitSlot());
    }, msUntilNextOrbitSlot());

    return () => {
      clearInterval(liveId);
      clearTimeout(slotTimeout);
      if (slotId) clearInterval(slotId);
    };
  }, [active, candidates.length, refreshLineup]);

  useAnimatedReaction(
    () => zoom.value > 1.45,
    (disabled, prev) => {
      if (disabled !== prev) runOnJS(setNodesDisabled)(disabled);
    },
    []
  );

  const toggleDive = () => {
    'worklet';
    const inside = zoom.value > 1.55;
    const next = inside ? 1 : 2.12;
    zoom.value = withTiming(next, { duration: 750, easing: Easing.inOut(Easing.cubic) });
    savedZoom.value = next;
    runOnJS(fireDiveHaptic)(!inside);
  };

  const pan = Gesture.Pan()
    .minDistance(6)
    .activeOffsetX([-4, 4])
    .activeOffsetY([-4, 4])
    .onUpdate((e) => {
      userRotation.value = savedRotation.value + e.translationX * 0.014;
      tiltY.value = clampWorklet(e.translationX * 0.055, -14, 14);
      tiltX.value = clampWorklet(-e.translationY * 0.045, -11, 11);
    })
    .onEnd(() => {
      savedRotation.value = userRotation.value;
      tiltX.value = withSpring(0, { damping: 14, stiffness: 120 });
      tiltY.value = withSpring(0, { damping: 14, stiffness: 120 });
    });

  const pinch = Gesture.Pinch()
    .onUpdate((e) => {
      const next = clampWorklet(savedZoom.value * e.scale, 1, 2.35);
      zoom.value = next;
    })
    .onEnd(() => {
      savedZoom.value = zoom.value;
    });

  const diveTap = Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(280)
    .onEnd(() => {
      toggleDive();
    });

  const composedStage = Gesture.Simultaneous(pan, pinch, diveTap);

  const orbitLayerStyle = useAnimatedStyle(() => ({
    transform: [
      { perspective: 900 },
      { rotateX: `${tiltX.value}deg` },
      { rotateY: `${tiltY.value}deg` },
      {
        scale: interpolate(zoom.value, [1, 2.2], [1, 1.08], Extrapolation.CLAMP),
      },
    ],
  }));

  const { cx, cy } = layout;
  const ringsStyle = useAnimatedStyle(() => ({
    transform: [
      { translateX: cx },
      { translateY: cy },
      { rotate: `${userRotation.value + autoRotation.value}rad` },
      { translateX: -cx },
      { translateY: -cy },
    ],
  }));

  const centerWrapStyle = useAnimatedStyle(() => {
    const z = zoom.value;
    return {
      position: 'absolute',
      left: layout.cx - CENTER_SIZE / 2 - 12,
      top: layout.cy - CENTER_SIZE / 2 - 12,
      transform: [
        {
          scale: interpolate(z, [1, 2.2], [1, 2.75], Extrapolation.CLAMP),
        },
      ],
      opacity: interpolate(z, [1, 2], [1, 1], Extrapolation.CLAMP),
    };
  });

  const diveOverlayStyle = useAnimatedStyle(() => ({
    opacity: interpolate(zoom.value, [1.55, 2], [0, 1], Extrapolation.CLAMP),
    transform: [
      {
        scale: interpolate(zoom.value, [1.55, 2.1], [0.92, 1], Extrapolation.CLAMP),
      },
    ],
  }));

  const warpStyle = useAnimatedStyle(() => ({
    opacity: interpolate(zoom.value, [1.2, 2], [0, 0.55], Extrapolation.CLAMP),
    transform: [
      {
        scale: interpolate(zoom.value, [1, 2.2], [0.6, 2.8], Extrapolation.CLAMP),
      },
    ],
  }));

  const hintCopy = isUiZh
    ? '拖动倾斜旋转 · 双指缩放 · 双击进入 · 人选随时间更新'
    : 'Drag to tilt & spin · Pinch · Double-tap to enter · Lineup shifts with time';

  const stage = (
    <View style={[styles.stage, { width: stageW, height: STAGE_H }]}>
      <Svg width={stageW} height={STAGE_H} style={StyleSheet.absoluteFill} pointerEvents="none">
        <Defs>
          <RadialGradient id={gradId} cx="50%" cy="42%" rx="58%" ry="62%">
            <Stop offset="0%" stopColor="#1d4ed8" stopOpacity="0.55" />
            <Stop offset="38%" stopColor="#312e81" stopOpacity="0.42" />
            <Stop offset="72%" stopColor="#0f172a" stopOpacity="0.92" />
            <Stop offset="100%" stopColor="#020617" stopOpacity="1" />
          </RadialGradient>
        </Defs>
        <Rect x={0} y={0} width={stageW} height={STAGE_H} fill={`url(#${gradId})`} />
      </Svg>

      <FlyingStarfield seeds={starSeeds} width={stageW} height={STAGE_H} drift={drift} zoom={zoom} />

      <Animated.View style={[styles.warpRing, warpStyle]} pointerEvents="none">
        <View style={[styles.warpRingInner, { width: stageW * 0.7, height: stageW * 0.7 }]} />
      </Animated.View>

      <GestureDetector gesture={composedStage}>
        <Animated.View style={[styles.gestureLayer, orbitLayerStyle]} collapsable={false}>
          <Animated.View style={[StyleSheet.absoluteFill, ringsStyle]} pointerEvents="none">
            <Svg width={stageW} height={STAGE_H}>
              <Circle
                cx={layout.cx}
                cy={layout.cy}
                r={layout.outerR}
                stroke="rgba(56,189,248,0.35)"
                strokeWidth={1.5}
                fill="none"
                strokeDasharray="5 9"
              />
              <Circle
                cx={layout.cx}
                cy={layout.cy}
                r={layout.orbitR}
                stroke="rgba(167,139,250,0.28)"
                strokeWidth={1}
                fill="none"
                strokeDasharray="3 7"
              />
              <Circle
                cx={layout.cx}
                cy={layout.cy}
                r={layout.innerR}
                stroke="rgba(34,211,238,0.2)"
                strokeWidth={1}
                fill="none"
              />
              {displayNodes.map((node, index) => {
                const step = (2 * Math.PI) / Math.max(displayNodes.length, 1);
                const a = -Math.PI / 2 + step * index;
                const x2 = layout.cx + Math.cos(a) * layout.orbitR;
                const y2 = layout.cy + Math.sin(a) * layout.orbitR;
                const color = ringColors[index % ringColors.length];
                return (
                  <Line
                    key={`spoke-${node.peerUserId}`}
                    x1={layout.cx}
                    y1={layout.cy}
                    x2={x2}
                    y2={y2}
                    stroke={color}
                    strokeOpacity={0.22}
                    strokeWidth={1.5}
                  />
                );
              })}
            </Svg>
          </Animated.View>

          <Animated.View style={[styles.centerWrap, centerWrapStyle]}>
            <View style={styles.centerGlow} />
            <View style={styles.centerBubble}>
              {centerAvatarUrl ? (
                <Image source={{ uri: centerAvatarUrl }} style={styles.centerAvatar} />
              ) : (
                <View style={styles.centerLogoWrap}>
                  <CircleLogo size={54} stroke="#38bdf8" />
                </View>
              )}
            </View>
            <View style={styles.centerLabelWrap}>
              <Text style={styles.centerLabelText}>{centerLabel}</Text>
            </View>
          </Animated.View>

          {displayNodes.map((node, index) => (
            <AnimatedOrbitBubble
              key={node.peerUserId}
              index={index}
              total={displayNodes.length}
              cx={layout.cx}
              cy={layout.cy}
              orbitR={layout.orbitR}
              size={index === 0 ? NODE_SIZE_FEATURED : NODE_SIZE}
              featured={index === 0}
              userRotation={userRotation}
              autoRotation={autoRotation}
              zoom={zoom}
              ringColor={ringColors[index % ringColors.length]}
              pct={matchPercent(node, index)}
              node={node}
              nodesDisabled={nodesDisabled}
              onPress={() => onPressNode?.(node.peerUserId)}
              onPressIn={() => onPressInNode?.(node.peerUserId)}
            />
          ))}
        </Animated.View>
      </GestureDetector>

      <Animated.View style={[styles.diveOverlay, diveOverlayStyle]} pointerEvents="none">
        <Text style={styles.diveTitle}>{isUiZh ? '进入你的引力圈' : "You're inside your orbit"}</Text>
        <Text style={styles.diveSub}>
          {isUiZh ? '双指捏合或双击以返回' : 'Pinch out or double-tap to return'}
        </Text>
      </Animated.View>

      <Text style={styles.timeKicker} pointerEvents="none">
        {timeLabel}
      </Text>
      {hintPlacement === 'inside' ? (
        <Text style={styles.hint} pointerEvents="none">
          {hintCopy}
        </Text>
      ) : null}
    </View>
  );

  if (hintPlacement === 'below') {
    return (
      <View style={styles.orbitStack}>
        {stage}
        <Text style={styles.hintBelow}>{hintCopy}</Text>
      </View>
    );
  }

  return stage;
}

const styles = StyleSheet.create({
  stage: {
    alignSelf: 'center',
    borderRadius: 22,
    borderWidth: 1,
    borderColor: 'rgba(103,232,249,0.35)',
    backgroundColor: '#020617',
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      web: {
        boxShadow:
          '0 0 40px rgba(56,189,248,0.18), 0 0 80px rgba(99,102,241,0.12), inset 0 0 60px rgba(15,23,42,0.8)',
      } as object,
      default: {},
    }),
  },
  orbitStack: {
    alignSelf: 'center',
    width: '100%',
    alignItems: 'center',
  },
  gestureLayer: {
    ...StyleSheet.absoluteFillObject,
  },
  warpRing: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
  warpRingInner: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.25)',
    backgroundColor: 'rgba(99,102,241,0.06)',
  },
  centerWrap: {
    width: CENTER_SIZE + 24,
    height: CENTER_SIZE + 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerGlow: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: (CENTER_SIZE + 24) / 2,
    backgroundColor: 'rgba(56,189,248,0.2)',
    shadowColor: '#38bdf8',
    shadowOpacity: 0.85,
    shadowRadius: 28,
    shadowOffset: { width: 0, height: 0 },
    elevation: 12,
  },
  centerBubble: {
    width: CENTER_SIZE,
    height: CENTER_SIZE,
    borderRadius: CENTER_SIZE / 2,
    borderWidth: 2,
    borderColor: 'rgba(186,230,253,0.55)',
    backgroundColor: 'rgba(255,255,255,0.1)',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    ...Platform.select({
      web: {
        boxShadow:
          '0 0 24px rgba(56,189,248,0.45), inset 0 8px 18px rgba(255,255,255,0.22), inset 0 -10px 20px rgba(15,23,42,0.35)',
      } as object,
      default: {
        shadowColor: '#38bdf8',
        shadowOpacity: 0.5,
        shadowRadius: 16,
        elevation: 10,
      },
    }),
  },
  centerAvatar: {
    width: CENTER_SIZE - 12,
    height: CENTER_SIZE - 12,
    borderRadius: (CENTER_SIZE - 12) / 2,
  },
  centerLogoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  centerLabelWrap: {
    position: 'absolute',
    bottom: 2,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
    backgroundColor: 'rgba(2,6,23,0.75)',
    borderWidth: 1,
    borderColor: 'rgba(56,189,248,0.4)',
  },
  centerLabelText: {
    color: '#bae6fd',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.35,
  },
  node: {
    alignItems: 'center',
  },
  bubbleGlow: {
    position: 'absolute',
    top: 0,
    shadowOpacity: 0.55,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
  },
  bubbleGlowFeatured: {
    shadowOpacity: 0.75,
    shadowRadius: 20,
  },
  pctBadge: {
    position: 'absolute',
    top: -2,
    zIndex: 4,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.35)',
    shadowOpacity: 0.65,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 0 },
    elevation: 6,
  },
  pctText: {
    color: '#fff',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  bubbleShell: {
    marginTop: 10,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    backgroundColor: 'rgba(255,255,255,0.08)',
    overflow: 'hidden',
    shadowOpacity: 0.5,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 0 },
    elevation: 8,
    ...Platform.select({
      web: {
        boxShadow: 'inset 0 6px 14px rgba(255,255,255,0.2), inset 0 -8px 16px rgba(15,23,42,0.4)',
      } as object,
      default: {},
    }),
  },
  bubbleShellFeatured: {
    borderWidth: 2.5,
    shadowOpacity: 0.7,
    shadowRadius: 16,
  },
  bubbleInner: {
    overflow: 'hidden',
    backgroundColor: 'rgba(15,23,42,0.35)',
  },
  avatarFallback: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(30,41,59,0.65)',
  },
  avatarFallbackText: {
    fontSize: 20,
    fontWeight: '800',
  },
  liveDot: {
    position: 'absolute',
    right: 4,
    bottom: 4,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#34d399',
    borderWidth: 2,
    borderColor: '#0f172a',
    zIndex: 3,
  },
  nodeName: {
    marginTop: 6,
    maxWidth: 80,
    color: '#e0f7ff',
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
    textShadowColor: 'rgba(56,189,248,0.5)',
    textShadowOffset: { width: 0, height: 0 },
    textShadowRadius: 6,
  },
  diveOverlay: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
  },
  diveTitle: {
    color: '#e0f2fe',
    fontSize: 18,
    fontWeight: '800',
    textAlign: 'center',
    letterSpacing: -0.3,
    textShadowColor: 'rgba(56,189,248,0.8)',
    textShadowRadius: 12,
    textShadowOffset: { width: 0, height: 0 },
  },
  diveSub: {
    marginTop: 8,
    color: '#94a3b8',
    fontSize: 12,
    fontWeight: '600',
    textAlign: 'center',
  },
  timeKicker: {
    position: 'absolute',
    top: 10,
    left: 0,
    right: 0,
    textAlign: 'center',
    color: 'rgba(186,230,253,0.92)',
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.35,
    textShadowColor: 'rgba(56,189,248,0.45)',
    textShadowRadius: 8,
    textShadowOffset: { width: 0, height: 0 },
  },
  hint: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    textAlign: 'center',
    color: 'rgba(148,163,184,0.85)',
    fontSize: 9,
    fontWeight: '600',
    letterSpacing: 0.15,
    lineHeight: 13,
  },
  hintBelow: {
    marginTop: 8,
    paddingHorizontal: 6,
    textAlign: 'center',
    color: 'rgba(148,163,184,0.9)',
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.15,
    lineHeight: 14,
  },
});
