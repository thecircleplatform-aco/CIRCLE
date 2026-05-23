import React, { useEffect, useMemo, useState } from 'react';
import { LayoutChangeEvent, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { runOnJS, useAnimatedReaction, useSharedValue, withTiming } from 'react-native-reanimated';

import { useShellTheme } from '../contexts/ShellThemeContext';
import { CHAT_BUBBLE } from '../lib/chatBubbleTheme';

type Props = {
  levels: number[];
  barCount?: number;
  /** 0–1 fraction shown as “played” (playback). Omit for live recording (full accent). */
  progress?: number;
  height?: number;
  variant?: 'incoming' | 'outgoing';
  /**
   * `wave` — filled waveform (playback-friendly).
   * `dots` — soft pill / bubble row (compact, for live recording).
   * `sticks` — vertical level bars (composer / compact surfaces).
   */
  presentation?: 'wave' | 'dots' | 'sticks';
  /** Override stick colors (Telegram voice bubble). */
  stickPlayedColor?: string;
  stickIdleColor?: string;
};

function resampleLevels(levels: number[], target: number): number[] {
  if (target <= 0) return [];
  if (!levels.length) {
    return Array.from({ length: target }, () => 0.12);
  }
  const out: number[] = [];
  for (let i = 0; i < target; i++) {
    const t = target <= 1 ? 0 : i / (target - 1);
    const idx = Math.min(levels.length - 1, Math.max(0, Math.floor(t * (levels.length - 1))));
    out.push(levels[idx] ?? 0.12);
  }
  return out;
}

function smoothTriple(y: number[]): number[] {
  return y.map((v, i) => {
    const a = y[Math.max(0, i - 1)] ?? v;
    const b = v;
    const c = y[Math.min(y.length - 1, i + 1)] ?? v;
    return (a + b * 2 + c) / 4;
  });
}

/** Smooth closed path: bottom edge → top wave (Catmull–Rom → cubic) → close. */
function waveFillPath(
  width: number,
  height: number,
  levels: number[],
  padY: number,
  pointBudget: number
): string {
  if (width <= 1 || height <= 4) return '';
  const n = Math.max(20, Math.min(100, Math.floor(pointBudget)));
  const raw = resampleLevels(levels, n);
  const sm = smoothTriple(smoothTriple(raw));
  const mid = height / 2;
  const maxAmp = Math.max(2, mid - padY);
  const pts = sm.map((hNorm, i) => {
    const t = n <= 1 ? 0 : i / (n - 1);
    const amp = maxAmp * (0.22 + hNorm * 0.78);
    return { x: t * width, y: mid - amp };
  });

  let d = `M 0 ${height} L 0 ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`;
  }
  d += ` L ${width} ${height} Z`;
  return d;
}

function waveStrokePath(
  width: number,
  height: number,
  levels: number[],
  padY: number,
  pointBudget: number
): string {
  if (width <= 1 || height <= 4) return '';
  const n = Math.max(20, Math.min(100, Math.floor(pointBudget)));
  const raw = resampleLevels(levels, n);
  const sm = smoothTriple(smoothTriple(raw));
  const mid = height / 2;
  const maxAmp = Math.max(2, mid - padY);
  const pts = sm.map((hNorm, i) => {
    const t = n <= 1 ? 0 : i / (n - 1);
    const amp = maxAmp * (0.22 + hNorm * 0.78);
    return { x: t * width, y: mid - amp };
  });
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const cp1x = p1.x + (p2.x - p0.x) / 6;
    const cp1y = p1.y + (p2.y - p0.y) / 6;
    const cp2x = p2.x - (p3.x - p1.x) / 6;
    const cp2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C ${cp1x} ${cp1y} ${cp2x} ${cp2y} ${p2.x} ${p2.y}`;
  }
  return d;
}

type DotSpec = { cx: number; cy: number; r: number; opacity: number };
type StickSpec = { x: number; y: number; w: number; h: number; opacity: number };

function stickSpecs(
  width: number,
  height: number,
  levels: number[],
  barCount: number,
  padY: number
): StickSpec[] {
  if (width <= 2 || height <= 4) return [];
  const n = Math.min(56, Math.max(14, Math.floor(barCount)));
  const raw = resampleLevels(levels, n);
  const sm = smoothTriple(raw);
  const gap = Math.max(1, Math.min(3, width * 0.02));
  const totalGap = gap * Math.max(0, n - 1);
  const stickW = Math.max(2, (width - totalGap) / n);
  const innerH = Math.max(4, height - padY * 2);
  const minH = Math.max(3, innerH * 0.14);
  const out: StickSpec[] = [];
  for (let i = 0; i < n; i++) {
    const hNorm = sm[i] ?? 0.12;
    const bh = minH + (innerH - minH) * (0.18 + hNorm * 0.82);
    const y = padY + (innerH - bh) / 2;
    const x = i * (stickW + gap);
    out.push({
      x,
      y,
      w: stickW,
      h: bh,
      opacity: 0.42 + hNorm * 0.52,
    });
  }
  return out;
}

function bubbleDots(width: number, height: number, levels: number[], count: number): DotSpec[] {
  if (width <= 2 || height <= 4 || count <= 0) return [];
  const raw = resampleLevels(levels, count);
  const sm = smoothTriple(raw);
  const mid = height / 2;
  const step = width / count;
  const maxR = Math.min(step * 0.42, height * 0.38);
  const minR = Math.max(1.8, maxR * 0.35);
  return sm.map((hNorm, i) => {
    const cx = (i + 0.5) * step;
    const t = count <= 1 ? 0 : i / (count - 1);
    const wobble = Math.sin(t * Math.PI * 2.1) * (height * 0.06);
    const r = minR + (maxR - minR) * (0.2 + hNorm * 0.8);
    const cy = mid + wobble + (hNorm - 0.35) * (height * 0.14);
    const opacity = 0.38 + hNorm * 0.52;
    return { cx, cy, r, opacity };
  });
}

export function WaveformVisualizer({
  levels,
  barCount = 28,
  progress,
  height = 34,
  variant = 'incoming',
  presentation = 'wave',
  stickPlayedColor,
  stickIdleColor,
}: Props) {
  const { theme } = useShellTheme();
  const [w, setW] = useState(0);
  const gradId = useMemo(() => `wf_${Math.random().toString(36).slice(2, 11)}`, []);

  const onLayout = (e: LayoutChangeEvent) => {
    const next = e.nativeEvent.layout.width;
    if (next > 0 && Math.abs(next - w) > 0.5) setW(next);
  };

  const padY = 5;
  const widthPx = Math.max(32, w || 120);
  const pointBudget = Math.max(barCount, Math.floor(widthPx / 3.4));

  const fillD = useMemo(
    () =>
      presentation === 'dots' || presentation === 'sticks'
        ? ''
        : waveFillPath(widthPx, height, levels, padY, pointBudget),
    [presentation, widthPx, height, levels, padY, pointBudget]
  );
  const strokeD = useMemo(
    () =>
      presentation === 'dots' || presentation === 'sticks'
        ? ''
        : waveStrokePath(widthPx, height, levels, padY, pointBudget),
    [presentation, widthPx, height, levels, padY, pointBudget]
  );

  const dots = useMemo(() => {
    if (presentation !== 'dots') return [];
    return bubbleDots(widthPx, height, levels, Math.min(32, Math.max(12, barCount)));
  }, [presentation, widthPx, height, levels, barCount]);

  const sticks = useMemo(() => {
    if (presentation !== 'sticks') return [];
    return stickSpecs(widthPx, height, levels, barCount, padY);
  }, [presentation, widthPx, height, levels, barCount, padY]);

  const prog = progress == null ? null : Math.max(0, Math.min(1, progress));
  const progressSv = useSharedValue(prog ?? 0);
  const [displayProgress, setDisplayProgress] = useState(prog ?? 0);

  useEffect(() => {
    if (prog == null) return;
    progressSv.value = withTiming(prog, { duration: 120 });
  }, [prog, progressSv]);

  useAnimatedReaction(
    () => progressSv.value,
    (next, prev) => {
      if (next === prev) return;
      runOnJS(setDisplayProgress)(next);
    },
    [progressSv]
  );

  const renderProgress = prog == null ? null : displayProgress;
  const outgoing = variant === 'outgoing';

  /** Outgoing bubble is light cyan (`CHAT_BUBBLE.outgoingBg`); white fills read as invisible. */
  const playedA = outgoing ? CHAT_BUBBLE.metaOutgoing : theme.accent;
  const playedB = outgoing ? CHAT_BUBBLE.mentionLinkOutgoing : theme.accent;
  const idleA = outgoing
    ? 'rgba(91, 143, 168, 0.28)'
    : theme.mode === 'dark'
      ? 'rgba(148,163,184,0.42)'
      : 'rgba(34, 158, 217, 0.22)';
  const idleB = outgoing
    ? 'rgba(91, 143, 168, 0.16)'
    : theme.mode === 'dark'
      ? 'rgba(148,163,184,0.26)'
      : 'rgba(15,23,42,0.1)';

  const strokeTop = outgoing
    ? 'rgba(91, 143, 168, 0.32)'
    : theme.mode === 'dark'
      ? 'rgba(126, 184, 212, 0.45)'
      : 'rgba(34, 158, 217, 0.28)';
  const dotFill = outgoing ? CHAT_BUBBLE.metaOutgoing : theme.accent;
  const stickFill =
    stickPlayedColor ?? (outgoing ? CHAT_BUBBLE.metaOutgoing : theme.accent);
  const stickIdle =
    stickIdleColor ??
    (outgoing
      ? 'rgba(91, 143, 168, 0.28)'
      : theme.mode === 'dark'
        ? 'rgba(148,163,184,0.42)'
        : 'rgba(34, 158, 217, 0.22)');

  const p0 = renderProgress == null ? 0 : renderProgress;
  const p1 = renderProgress == null ? 1 : Math.min(1, renderProgress + 0.0001);

  return (
    <View style={[styles.wrap, { height }]} onLayout={onLayout}>
      {w > 0 && presentation === 'dots' && dots.length ? (
        <Svg width={w} height={height} viewBox={`0 0 ${widthPx} ${height}`}>
          {dots.map((d, i) => (
            <Circle
              key={i}
              cx={d.cx}
              cy={d.cy}
              r={d.r}
              fill={dotFill}
              opacity={d.opacity}
            />
          ))}
        </Svg>
      ) : w > 0 && presentation === 'sticks' && sticks.length ? (
        <Svg width={w} height={height} viewBox={`0 0 ${widthPx} ${height}`}>
          {sticks.map((s, i) => {
            const nSt = sticks.length;
            const t = nSt <= 1 ? 0 : i / (nSt - 1);
            const played = renderProgress == null ? true : t <= renderProgress + 0.001;
            const fill = played ? stickFill : stickIdle;
            const op = played ? Math.min(1, s.opacity + 0.14) : Math.min(1, s.opacity * 0.68);
            const cap = Math.min(s.w * 0.5, 4);
            return (
              <Rect
                key={i}
                x={s.x}
                y={s.y}
                width={s.w}
                height={s.h}
                rx={cap}
                ry={cap}
                fill={fill}
                opacity={op}
              />
            );
          })}
        </Svg>
      ) : w > 0 && fillD && presentation === 'wave' ? (
        <Svg width={w} height={height} viewBox={`0 0 ${widthPx} ${height}`}>
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2={widthPx} y2="0" gradientUnits="userSpaceOnUse">
              {prog == null ? (
                <>
                  <Stop offset="0" stopColor={playedA} stopOpacity={0.92} />
                  <Stop offset="1" stopColor={playedB} stopOpacity={0.75} />
                </>
              ) : (
                <>
                  <Stop offset="0" stopColor={playedA} stopOpacity={1} />
                  <Stop offset={`${p0 * 100}%`} stopColor={playedB} stopOpacity={1} />
                  <Stop offset={`${p1 * 100}%`} stopColor={idleA} stopOpacity={1} />
                  <Stop offset="1" stopColor={idleB} stopOpacity={1} />
                </>
              )}
            </LinearGradient>
          </Defs>
          <Path d={fillD} fill={`url(#${gradId})`} />
          <Path d={strokeD} fill="none" stroke={strokeTop} strokeWidth={outgoing ? 1.25 : 1} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
      ) : (
        <View style={styles.placeholder} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  placeholder: {
    flex: 1,
    minHeight: 8,
    borderRadius: 4,
    backgroundColor: 'rgba(148,163,184,0.12)',
  },
});
