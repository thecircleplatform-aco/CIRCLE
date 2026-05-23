import React, { useCallback, useMemo, useState } from 'react';
import {
  LayoutChangeEvent,
  PanResponder,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Line, Path, Rect, Stop } from 'react-native-svg';
import { RotateCcw } from 'lucide-react-native';
import type { ToneAdjustments } from '../../lib/dropImageStudioTypes';
import { DEFAULT_TONE } from '../../lib/dropImageStudioTypes';

type Channel = 'master' | 'red' | 'green' | 'blue';

const TONE_MIN = -40;
const TONE_MAX = 40;
const HUE_MIN = -60;
const HUE_MAX = 60;

type Preset = { id: string; label: string; tone: ToneAdjustments };

const PRESETS: Preset[] = [
  { id: 'reset', label: 'Reset', tone: { ...DEFAULT_TONE } },
  { id: 'vivid', label: 'Vivid', tone: { brightness: 5, contrast: 18, saturation: 28, warmth: 0, hue: 0 } },
  { id: 'fade', label: 'Fade', tone: { brightness: 8, contrast: -12, saturation: -18, warmth: 6, hue: 0 } },
  { id: 'noir', label: 'Noir', tone: { brightness: -5, contrast: 22, saturation: -40, warmth: 0, hue: 0 } },
  { id: 'warm', label: 'Warm', tone: { brightness: 4, contrast: 8, saturation: 12, warmth: 28, hue: 0 } },
  { id: 'cool', label: 'Cool', tone: { brightness: 2, contrast: 10, saturation: 8, warmth: -22, hue: -8 } },
];

/** Map normalized input 0..1 through brightness/contrast percent knobs. */
function curveY(x: number, brightness: number, contrast: number): number {
  const b = brightness / 100;
  const c = 1 + contrast / 100;
  let y = (x - 0.5) * c + 0.5 + b;
  return Math.max(0, Math.min(1, y));
}

function buildCurvePath(
  w: number,
  h: number,
  pad: number,
  brightness: number,
  contrast: number,
  channelOffset = 0,
): string {
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  const steps = 48;
  const pts: string[] = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const y = curveY(t, brightness + channelOffset * 0.15, contrast);
    const px = pad + t * innerW;
    const py = pad + (1 - y) * innerH;
    pts.push(`${i === 0 ? 'M' : 'L'}${px.toFixed(1)},${py.toFixed(1)}`);
  }
  return pts.join(' ');
}

function fakeHistogramBars(count: number, seed: number): number[] {
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = Math.sin(i * 0.35 + seed) * 0.3 + Math.cos(i * 0.12 + seed * 2) * 0.2 + 0.45;
    out.push(Math.max(0.08, Math.min(1, v)));
  }
  return out;
}

type EditorColors = {
  text: string;
  textMuted: string;
  accent: string;
  panelBorder: string;
  chip: string;
  chipActive: string;
  graphBg: string;
  grid: string;
};

type Props = {
  tone: ToneAdjustments;
  onChange: (tone: ToneAdjustments) => void;
  editor: EditorColors;
};

function ParamSlider({
  label,
  value,
  min,
  max,
  step,
  onChange,
  gradient,
  editor,
  format = (v: number) => String(v),
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step: number;
  onChange: (v: number) => void;
  gradient?: [string, string];
  editor: EditorColors;
  format?: (v: number) => string;
}) {
  const [trackW, setTrackW] = useState(0);
  const ratio = (value - min) / (max - min);

  const setFromX = useCallback(
    (x: number) => {
      if (trackW <= 0) return;
      const r = Math.max(0, Math.min(1, x / trackW));
      const raw = min + r * (max - min);
      const snapped = Math.round(raw / step) * step;
      onChange(Math.max(min, Math.min(max, snapped)));
    },
    [trackW, min, max, step, onChange],
  );

  const pan = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onMoveShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => setFromX(e.nativeEvent.locationX),
        onPanResponderMove: (e) => setFromX(e.nativeEvent.locationX),
      }),
    [setFromX],
  );

  return (
    <View style={styles.sliderBlock}>
      <View style={styles.sliderHead}>
        <Text style={[styles.sliderLabel, { color: editor.text }]}>{label}</Text>
        <Text style={[styles.sliderValue, { color: editor.textMuted }]}>{format(value)}</Text>
      </View>
      <View
        style={[styles.sliderTrack, { backgroundColor: editor.chip, borderColor: editor.panelBorder }]}
        onLayout={(e: LayoutChangeEvent) => setTrackW(e.nativeEvent.layout.width)}
        {...pan.panHandlers}
      >
        {gradient ? (
          <View
            style={[
              StyleSheet.absoluteFill,
              {
                borderRadius: 6,
                ...(Platform.OS === 'web'
                  ? { backgroundImage: `linear-gradient(90deg, ${gradient[0]}, ${gradient[1]})` }
                  : { backgroundColor: gradient[1] }),
              },
            ]}
            pointerEvents="none"
          />
        ) : null}
        <View
          style={[
            styles.sliderFill,
            {
              width: `${ratio * 100}%`,
              backgroundColor: editor.accent,
              opacity: gradient ? 0 : 0.35,
            },
          ]}
          pointerEvents="none"
        />
        <View
          style={[
            styles.sliderThumb,
            {
              left: trackW > 0 ? Math.max(0, Math.min(trackW - 18, ratio * trackW - 9)) : `${ratio * 100}%`,
              backgroundColor: editor.accent,
              borderColor: editor.panelBorder,
            },
          ]}
          pointerEvents="none"
        />
      </View>
    </View>
  );
}

export default function StudioColorAdjustPanel({ tone, onChange, editor }: Props) {
  const [channel, setChannel] = useState<Channel>('master');
  const graphW = 320;
  const graphH = 88;
  const pad = 10;

  const channelOffset = channel === 'red' ? 4 : channel === 'green' ? -2 : channel === 'blue' ? -4 : 0;
  const strokeColor =
    channel === 'red' ? '#f87171' : channel === 'green' ? '#4ade80' : channel === 'blue' ? '#60a5fa' : editor.accent;

  const hist = useMemo(() => fakeHistogramBars(32, tone.contrast + tone.brightness), [tone.contrast, tone.brightness]);

  const curvePath = useMemo(
    () => buildCurvePath(graphW, graphH, pad, tone.brightness, tone.contrast, channelOffset),
    [tone.brightness, tone.contrast, channelOffset],
  );

  const patch = (p: Partial<ToneAdjustments>) => onChange({ ...tone, ...p });

  return (
    <View style={styles.wrap}>
      <View style={styles.channelRow}>
        {(['master', 'red', 'green', 'blue'] as Channel[]).map((ch) => {
          const active = channel === ch;
          const label = ch === 'master' ? 'RGB' : ch[0].toUpperCase();
          const dot =
            ch === 'red' ? '#f87171' : ch === 'green' ? '#4ade80' : ch === 'blue' ? '#60a5fa' : editor.text;
          return (
            <Pressable
              key={ch}
              onPress={() => setChannel(ch)}
              style={[
                styles.channelChip,
                {
                  backgroundColor: active ? editor.chipActive : editor.chip,
                  borderColor: active ? editor.accent : editor.panelBorder,
                },
              ]}
            >
              <View style={[styles.channelDot, { backgroundColor: dot }]} />
              <Text style={[styles.channelLabel, { color: active ? editor.text : editor.textMuted }]}>{label}</Text>
            </Pressable>
          );
        })}
        <Pressable
          onPress={() => onChange({ ...DEFAULT_TONE })}
          style={[styles.resetChip, { borderColor: editor.panelBorder }]}
          accessibilityLabel="Reset adjustments"
        >
          <RotateCcw size={14} color={editor.textMuted} />
        </Pressable>
      </View>

      <View style={[styles.graphCard, { backgroundColor: editor.graphBg, borderColor: editor.panelBorder }]}>
        <Svg width="100%" height={graphH} viewBox={`0 0 ${graphW} ${graphH}`} preserveAspectRatio="none">
          <Defs>
            <LinearGradient id="satGrad" x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0" stopColor="#6b7280" />
              <Stop offset="0.5" stopColor={strokeColor} />
              <Stop offset="1" stopColor={strokeColor} />
            </LinearGradient>
          </Defs>
          {hist.map((h, i) => {
            const barW = (graphW - pad * 2) / hist.length;
            const x = pad + i * barW;
            const barH = h * (graphH - pad * 2) * 0.55;
            return (
              <Rect
                key={`h-${i}`}
                x={x}
                y={graphH - pad - barH}
                width={Math.max(2, barW - 1)}
                height={barH}
                fill={editor.grid}
                opacity={0.55}
              />
            );
          })}
          <Line x1={pad} y1={graphH - pad} x2={graphW - pad} y2={pad} stroke={editor.grid} strokeWidth={1} strokeDasharray="4 4" />
          <Path d={curvePath} fill="none" stroke={strokeColor} strokeWidth={2.5} strokeLinecap="round" strokeLinejoin="round" />
        </Svg>
        <Text style={[styles.graphCaption, { color: editor.textMuted }]}>Tone curve · drag sliders below</Text>
      </View>

      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.presetRow}>
        {PRESETS.map((p) => (
          <Pressable
            key={p.id}
            onPress={() => onChange({ ...p.tone })}
            style={[styles.presetChip, { borderColor: editor.panelBorder, backgroundColor: editor.chip }]}
          >
            <Text style={[styles.presetText, { color: editor.text }]}>{p.label}</Text>
          </Pressable>
        ))}
      </ScrollView>

      <ParamSlider
        label="Exposure"
        value={tone.brightness}
        min={TONE_MIN}
        max={TONE_MAX}
        step={1}
        onChange={(brightness) => patch({ brightness })}
        editor={editor}
        format={(v) => (v > 0 ? `+${v}` : String(v))}
      />
      <ParamSlider
        label="Contrast"
        value={tone.contrast}
        min={TONE_MIN}
        max={TONE_MAX}
        step={1}
        onChange={(contrast) => patch({ contrast })}
        editor={editor}
        format={(v) => (v > 0 ? `+${v}` : String(v))}
      />
      <ParamSlider
        label="Saturation"
        value={tone.saturation}
        min={TONE_MIN}
        max={TONE_MAX}
        step={1}
        onChange={(saturation) => patch({ saturation })}
        gradient={['#6b7280', '#f43f5e']}
        editor={editor}
        format={(v) => (v > 0 ? `+${v}` : String(v))}
      />
      <ParamSlider
        label="Warmth"
        value={tone.warmth ?? 0}
        min={TONE_MIN}
        max={TONE_MAX}
        step={1}
        onChange={(warmth) => patch({ warmth })}
        gradient={['#38bdf8', '#f97316']}
        editor={editor}
        format={(v) => (v > 0 ? `+${v}` : String(v))}
      />
      <ParamSlider
        label="Hue"
        value={tone.hue ?? 0}
        min={HUE_MIN}
        max={HUE_MAX}
        step={1}
        onChange={(hue) => patch({ hue })}
        gradient={['#ef4444', '#22c55e', '#3b82f6', '#ef4444']}
        editor={editor}
        format={(v) => `${v}°`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 12, paddingBottom: 4 },
  channelRow: { flexDirection: 'row', alignItems: 'center', gap: 6, flexWrap: 'wrap' },
  channelChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 7,
    borderRadius: 8,
    borderWidth: 1,
  },
  channelDot: { width: 8, height: 8, borderRadius: 4 },
  channelLabel: { fontSize: 12, fontWeight: '700' },
  resetChip: {
    marginLeft: 'auto',
    width: 34,
    height: 34,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  graphCard: {
    borderRadius: 10,
    borderWidth: 1,
    overflow: 'hidden',
    paddingBottom: 6,
  },
  graphCaption: {
    fontSize: 10,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 2,
    letterSpacing: 0.3,
  },
  presetRow: { gap: 8, paddingVertical: 2 },
  presetChip: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 999,
    borderWidth: 1,
  },
  presetText: { fontSize: 12, fontWeight: '700' },
  sliderBlock: { gap: 6 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  sliderLabel: { fontSize: 13, fontWeight: '600' },
  sliderValue: { fontSize: 12, fontWeight: '700', fontVariant: ['tabular-nums'] },
  sliderTrack: {
    height: 36,
    borderRadius: 8,
    borderWidth: 1,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  sliderFill: { position: 'absolute', left: 0, top: 0, bottom: 0, borderRadius: 8 },
  sliderThumb: {
    position: 'absolute',
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    top: 9,
    marginTop: -9,
  },
});
