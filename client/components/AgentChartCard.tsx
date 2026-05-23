import React from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, Line, Path, Rect, Text as SvgText } from 'react-native-svg';
import { CHAT_TILE_BASE_COLOR } from '../assets/screen-backgrounds/loadTileInner';

type Props = {
  title: string;
  labels: string[];
  values: number[];
  tone?: 'eddie' | 'ghost';
  chartType?: 'bar' | 'pie';
  size?: 'small' | 'normal';
  lightMode?: boolean;
};

function polar(cx: number, cy: number, r: number, angleDeg: number) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx: number, cy: number, r: number, startDeg: number, endDeg: number) {
  const start = polar(cx, cy, r, endDeg);
  const end = polar(cx, cy, r, startDeg);
  const large = endDeg - startDeg <= 180 ? '0' : '1';
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${large} 0 ${end.x} ${end.y} Z`;
}

export function AgentChartCard({
  title,
  labels,
  values,
  tone = 'eddie',
  chartType = 'bar',
  size = 'normal',
  lightMode = false,
}: Props) {
  const width = size === 'small' ? 220 : 300;
  const height = size === 'small' ? 132 : 170;
  const chartX = 36;
  const chartY = 22;
  const chartW = size === 'small' ? 170 : 246;
  const chartH = size === 'small' ? 74 : 108;
  const max = Math.max(1, ...values);
  const barGap = 10;
  const barW = Math.max(14, Math.floor((chartW - barGap * (values.length - 1)) / values.length));
  const palette =
    tone === 'ghost'
      ? lightMode
        ? { bar: '#dc2626', axis: '#991b1b', text: '#7f1d1d' }
        : { bar: '#ef4444', axis: '#fca5a5', text: '#fecaca' }
      : lightMode
        ? { bar: '#0284c7', axis: '#075985', text: '#0c4a6e' }
        : { bar: '#0284c7', axis: '#0369a1', text: '#0c4a6e' };
  const piePalette = tone === 'ghost'
    ? lightMode
      ? ['#dc2626', '#ef4444', '#f87171', '#fca5a5', '#991b1b', '#b91c1c']
      : ['#ef4444', '#f87171', '#fca5a5', '#fecaca', '#7f1d1d', '#dc2626']
    : lightMode
      ? ['#0284c7', '#0ea5e9', '#38bdf8', '#7dd3fc', '#0369a1', '#075985']
      : ['#0284c7', '#0ea5e9', '#38bdf8', '#0e7490', '#0369a1', '#075985'];
  const total = Math.max(1, values.reduce((a, b) => a + Math.max(0, b), 0));
  const pieCx = width * 0.32;
  const pieCy = size === 'small' ? 70 : 84;
  const pieR = size === 'small' ? 34 : 42;
  const isEddie = tone === 'eddie';
  const svgBgFill = isEddie ? CHAT_TILE_BASE_COLOR : lightMode ? '#ffffff' : 'rgba(15, 23, 42, 0.42)';

  return (
    <View style={[styles.wrap, isEddie && styles.wrapEddie, lightMode && !isEddie && styles.wrapLight]}>
      <Text
        style={[
          styles.title,
          tone === 'ghost' && styles.titleGhost,
          isEddie && styles.titleEddie,
          lightMode && !isEddie && styles.titleLight,
        ]}
      >
        {title}
      </Text>
      <Svg width={width} height={height}>
        <Rect x={0} y={0} width={width} height={height} rx={6} fill={svgBgFill} />
        {chartType === 'pie' ? (
          <>
            <Circle cx={pieCx} cy={pieCy} r={pieR + 1} fill="transparent" stroke={palette.axis} strokeWidth="1" />
            {values.map((v, i) => {
              const portion = Math.max(0, v) / total;
              const prev = values.slice(0, i).reduce((a, b) => a + Math.max(0, b), 0) / total;
              const startDeg = prev * 360;
              const endDeg = (prev + portion) * 360;
              if (portion <= 0) return null;
              return (
                <Path
                  key={`pie-${labels[i]}-${i}`}
                  d={arcPath(pieCx, pieCy, pieR, startDeg, endDeg)}
                  fill={piePalette[i % piePalette.length]}
                />
              );
            })}
            {labels.map((label, i) => {
              const y = 30 + i * 15;
              return (
                <React.Fragment key={`legend-${label}-${i}`}>
                  <Rect x={width * 0.56} y={y - 8} width={8} height={8} rx={2} fill={piePalette[i % piePalette.length]} />
                  <SvgText x={width * 0.56 + 12} y={y} fontSize="10" fill={palette.text}>
                    {`${label.slice(0, 12)}: ${values[i]}`}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </>
        ) : (
          <>
            <Line x1={chartX} y1={chartY + chartH} x2={chartX + chartW} y2={chartY + chartH} stroke={palette.axis} strokeWidth="1" />
            <Line x1={chartX} y1={chartY} x2={chartX} y2={chartY + chartH} stroke={palette.axis} strokeWidth="1" />
            {values.map((v, i) => {
              const h = Math.max(2, Math.round((v / max) * chartH));
              const x = chartX + i * (barW + barGap);
              const y = chartY + chartH - h;
              const lx = x + barW / 2;
              return (
                <React.Fragment key={`${labels[i]}-${i}`}>
                  <Rect x={x} y={y} width={barW} height={h} rx={3} fill={palette.bar} />
                  <SvgText x={lx} y={chartY + chartH + 14} fontSize="10" textAnchor="middle" fill={palette.text}>
                    {labels[i].slice(0, 9)}
                  </SvgText>
                  <SvgText x={lx} y={Math.max(10, y - 4)} fontSize="10" textAnchor="middle" fill={palette.text}>
                    {String(v)}
                  </SvgText>
                </React.Fragment>
              );
            })}
          </>
        )}
      </Svg>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginTop: 8,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(148,163,184,0.45)',
    paddingHorizontal: 8,
    paddingVertical: 8,
    backgroundColor: 'rgba(2,6,23,0.2)',
  },
  wrapEddie: {
    backgroundColor: 'transparent',
    borderColor: 'rgba(180, 155, 115, 0.35)',
    paddingHorizontal: 4,
    paddingVertical: 4,
  },
  wrapLight: {
    backgroundColor: 'rgba(255,255,255,0.95)',
    borderColor: 'rgba(15,23,42,0.22)',
  },
  title: {
    color: '#bae6fd',
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 4,
    paddingHorizontal: 4,
  },
  titleEddie: {
    color: '#0c4a6e',
  },
  titleGhost: {
    color: '#fecaca',
  },
  titleLight: {
    color: '#0f172a',
  },
});
