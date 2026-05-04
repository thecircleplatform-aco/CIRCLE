import * as Clipboard from 'expo-clipboard';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Line, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { chatPathForRoute } from '../../lib/chatRoute';
import { circlePulseIndex } from '../../lib/circlePulseScore';
import type { DiscoverCircle } from '../../lib/circleSpacesApi';

const LINE_COLORS = ['#22d3ee', '#f472b6', '#a78bfa', '#fde047', '#4ade80', '#fb923c', '#f87171'];
const MAX_SERIES = 6;
const HISTORY_CAP = 36;
const CHART_H = 104;
const PAD_L = 30;
const PAD_R = 6;
const PAD_T = 14;
const PAD_B = 20;

type Point = { ts: number; activity: number; members: number; lastActivityAt: number };

function slugKey(row: DiscoverCircle): string {
  return String(row.slug || row.title || '')
    .trim()
    .toLowerCase();
}

function displaySlug(row: DiscoverCircle): string {
  const s = String(row.slug || '').trim();
  return s || row.title.slice(0, 12);
}

function pickSeries(
  rows: DiscoverCircle[],
  pinned: string | null,
  now: number
): { key: string; label: string; color: string }[] {
  const enriched = rows
    .map((r) => ({
      key: slugKey(r),
      label: displaySlug(r),
      score: circlePulseIndex(r.lastActivityAt, r.memberCount, now),
    }))
    .filter((x) => x.key.length > 0);
  enriched.sort((a, b) => b.score - a.score);
  const out: { key: string; label: string; color: string }[] = [];
  const pin = pinned?.trim().toLowerCase() || null;
  if (pin) {
    const hit = enriched.find((e) => e.key === pin);
    if (hit) out.push({ ...hit, color: LINE_COLORS[0] });
  }
  let i = out.length;
  for (const e of enriched) {
    if (out.length >= MAX_SERIES) break;
    if (out.some((o) => o.key === e.key)) continue;
    out.push({ ...e, color: LINE_COLORS[i % LINE_COLORS.length] });
    i++;
  }
  return out.map((e, idx) => ({ ...e, color: LINE_COLORS[idx % LINE_COLORS.length] }));
}

function buildPolyline(
  points: Point[],
  value: (p: Point) => number,
  plotW: number,
  plotH: number,
  yMin: number,
  yMax: number
): string {
  if (points.length < 2) return '';
  const span = Math.max(1e-6, yMax - yMin);
  return points
    .map((p, i) => {
      const x = (i / (points.length - 1)) * plotW;
      const v = value(p);
      const yn = (v - yMin) / span;
      const y = plotH - yn * plotH;
      return `${PAD_L + x},${PAD_T + y}`;
    })
    .join(' ');
}

export function CirclePublicLiveTerminal(props: {
  discover: DiscoverCircle[] | null;
  pinnedSlug: string | null;
  chartWidth: number;
  darkMode: boolean;
  livePollUtc: number;
}) {
  const { discover, pinnedSlug, chartWidth, darkMode, livePollUtc } = props;

  const historyRef = useRef<Record<string, Point[]>>({});
  const [seriesVersion, setSeriesVersion] = useState(0);

  useEffect(() => {
    if (!discover?.length || !livePollUtc) return;
    const ts = livePollUtc;
    const hist = historyRef.current;
    for (const row of discover) {
      const k = slugKey(row);
      if (!k) continue;
      const pt: Point = {
        ts,
        activity: circlePulseIndex(row.lastActivityAt, row.memberCount, ts),
        members: Math.max(0, Math.round(row.memberCount)),
        lastActivityAt: row.lastActivityAt,
      };
      const arr = hist[k] ?? [];
      arr.push(pt);
      while (arr.length > HISTORY_CAP) arr.shift();
      hist[k] = arr;
    }
    setSeriesVersion((n) => n + 1);
  }, [discover, livePollUtc]);

  const meta = useMemo(() => pickSeries(discover ?? [], pinnedSlug, livePollUtc || Date.now()), [discover, pinnedSlug, livePollUtc]);

  const skin = darkMode ? skinDark : skinLight;
  const plotW = Math.max(44, chartWidth - PAD_L - PAD_R);
  const innerH = CHART_H - PAD_T - PAD_B;

  const activityPolylines = useMemo(() => {
    return meta.map((m) => {
      const pts = historyRef.current[m.key] ?? [];
      const line = buildPolyline(pts, (p) => p.activity, plotW, innerH, 0, 100);
      return { key: m.key, color: m.color, line };
    });
  }, [meta, plotW, innerH, seriesVersion]);

  const membersPolylines = useMemo(() => {
    let yMax = 8;
    for (const m of meta) {
      for (const p of historyRef.current[m.key] ?? []) {
        yMax = Math.max(yMax, p.members + 2);
      }
    }
    return meta.map((m) => {
      const pts = historyRef.current[m.key] ?? [];
      const line = buildPolyline(pts, (p) => p.members, plotW, innerH, 0, yMax);
      return { key: m.key, color: m.color, line };
    });
  }, [meta, plotW, innerH, seriesVersion]);

  const hasActivityLines = activityPolylines.some((x) => x.line.length > 0);
  const hasMemberLines = membersPolylines.some((x) => x.line.length > 0);
  const timeLabel =
    livePollUtc > 0
      ? new Date(livePollUtc).toLocaleTimeString(undefined, {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false,
        })
      : '—';

  const [copiedHint, setCopiedHint] = useState(false);
  const sharePath = pinnedSlug?.trim()
    ? chatPathForRoute({ mode: 'circle', targetId: pinnedSlug.trim() })
    : '';
  const shareAbsolute =
    Platform.OS === 'web' && typeof window !== 'undefined' && window.location?.origin
      ? `${window.location.origin}${sharePath}`
      : sharePath;

  const copyLink = useCallback(async () => {
    if (!shareAbsolute) return;
    try {
      await Clipboard.setStringAsync(shareAbsolute);
      setCopiedHint(true);
      setTimeout(() => setCopiedHint(false), 2400);
    } catch {
      /* ignore */
    }
  }, [shareAbsolute]);

  if (!discover?.length) {
    return null;
  }

  return (
    <View style={[styles.wrap, { borderColor: skin.border }]}>
      <Text style={[styles.title, { color: skin.title }]}>Live terminals</Text>
      <Text style={[styles.sub, { color: skin.sub }]}>
        Lines update from <Text style={{ fontWeight: '600', color: skin.accent }}>/api/circles</Text> on each poll.
        Series = activity index (0–100) and member count from the server—{' '}
        <Text style={{ fontStyle: 'italic' }}>not</Text> trade prices.
      </Text>

      <Text style={[styles.panelLabel, { color: skin.muted }]}>Activity index</Text>
      <View style={[styles.chartFrame, { backgroundColor: skin.panelBg }]}>
        <Svg width={chartWidth} height={CHART_H}>
          <Rect x={0} y={0} width={chartWidth} height={CHART_H} fill={skin.panelBg} />
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const y = PAD_T + innerH * t;
            return (
              <Line
                key={`ag-${t}`}
                x1={PAD_L}
                y1={y}
                x2={PAD_L + plotW}
                y2={y}
                stroke={skin.grid}
                strokeWidth={1}
                strokeDasharray="4 5"
              />
            );
          })}
          <Line
            x1={PAD_L}
            y1={PAD_T + innerH}
            x2={PAD_L + plotW}
            y2={PAD_T + innerH}
            stroke={skin.axis}
            strokeWidth={1.2}
          />
          <Line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={PAD_T + innerH} stroke={skin.axis} strokeWidth={1.2} />
          <SvgText x={PAD_L - 22} y={PAD_T + 6} fill={skin.muted} fontSize={9}>
            100
          </SvgText>
          <SvgText x={PAD_L - 18} y={PAD_T + innerH} fill={skin.muted} fontSize={9}>
            0
          </SvgText>
          {activityPolylines.map(({ key, color, line }) =>
            line ? (
              <Polyline key={key} fill="none" stroke={color} strokeWidth={2.2} points={line} strokeLinecap="round" />
            ) : null
          )}
        </Svg>
      </View>

      <Text style={[styles.panelLabel, { color: skin.muted, marginTop: 10 }]}>Member base</Text>
      <View style={[styles.chartFrame, { backgroundColor: skin.panelBg }]}>
        <Svg width={chartWidth} height={CHART_H}>
          <Rect x={0} y={0} width={chartWidth} height={CHART_H} fill={skin.panelBg} />
          {[0, 1, 2, 3].map((i) => {
            const t = i / 3;
            const y = PAD_T + innerH * t;
            return (
              <Line
                key={`mg-${i}`}
                x1={PAD_L}
                y1={y}
                x2={PAD_L + plotW}
                y2={y}
                stroke={skin.grid}
                strokeWidth={1}
                strokeDasharray="3 6"
              />
            );
          })}
          <Line
            x1={PAD_L}
            y1={PAD_T + innerH}
            x2={PAD_L + plotW}
            y2={PAD_T + innerH}
            stroke={skin.axis}
            strokeWidth={1.2}
          />
          <Line x1={PAD_L} y1={PAD_T} x2={PAD_L} y2={PAD_T + innerH} stroke={skin.axis} strokeWidth={1.2} />
          {membersPolylines.map(({ key, color, line }) =>
            line ? (
              <Polyline key={`m-${key}`} fill="none" stroke={color} strokeWidth={2} points={line} strokeLinecap="round" opacity={0.95} />
            ) : null
          )}
        </Svg>
      </View>

      <View style={[styles.legend, { flexWrap: 'wrap' }]}>
        {meta.map((m) => (
          <View key={m.key} style={styles.legendRow}>
            <View style={[styles.legendSwatch, { backgroundColor: m.color }]} />
            <Text style={[styles.legendText, { color: skin.title }]} numberOfLines={1}>
              {m.label}
              {pinnedSlug && m.key === pinnedSlug.trim().toLowerCase() ? ' · here' : ''}
            </Text>
          </View>
        ))}
      </View>

      <Text style={[styles.sample, { color: skin.muted }]}>
        Last poll (UTC clock local): {timeLabel} · need ≥2 polls for full lines
      </Text>

      {!hasActivityLines && !hasMemberLines ? (
        <Text style={[styles.wait, { color: skin.sub }]}>Collecting second sample on the next refresh…</Text>
      ) : null}

      {sharePath ? (
        <View style={[styles.shareCard, { borderColor: skin.border, backgroundColor: skin.shareBg }]}>
          <Text style={[styles.shareTitle, { color: skin.title }]}>Share & surface this circle</Text>
          <Text style={[styles.shareBody, { color: skin.sub }]}>
            Each person uses <Text style={{ fontWeight: '600', color: skin.accent }}>one canonical URL</Text> (no referral
            codes). Visiting and joining helps communities trend on fresh activity.
          </Text>
          <Text
            selectable
            style={[styles.shareUrl, { color: skin.title }]}
            numberOfLines={2}
          >
            {shareAbsolute || sharePath}
          </Text>
          <Pressable
            onPress={() => void copyLink()}
            style={({ pressed }) => [
              styles.copyBtn,
              { backgroundColor: skin.ctaBg },
              pressed && { opacity: 0.88 },
            ]}
          >
            <Text style={styles.copyBtnText}>{copiedHint ? 'Copied · paste anywhere' : 'Copy invite link'}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

const skinLight = {
  title: '#0f172a',
  sub: '#475569',
  muted: '#64748b',
  accent: '#0284c7',
  grid: 'rgba(15,23,42,0.1)',
  axis: 'rgba(15,23,42,0.35)',
  panelBg: '#ffffff',
  border: 'rgba(71, 85, 105, 0.18)',
  shareBg: 'rgba(2,132,199,0.06)',
  ctaBg: '#0369a1',
};

const skinDark = {
  title: '#e2e8f0',
  sub: '#94a3b8',
  muted: '#64748b',
  accent: '#38bdf8',
  grid: 'rgba(248,250,252,0.06)',
  axis: 'rgba(148,163,184,0.45)',
  panelBg: 'rgba(2, 6, 23, 0.94)',
  border: 'rgba(148,163,184,0.22)',
  shareBg: 'rgba(56,189,248,0.08)',
  ctaBg: '#0284c7',
};

const styles = StyleSheet.create({
  wrap: {
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 12,
    marginHorizontal: 4,
    marginTop: 4,
    gap: 6,
  },
  title: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  sub: {
    fontSize: 11,
    lineHeight: 16,
    fontWeight: '400',
  },
  panelLabel: {
    fontSize: 10,
    fontWeight: '600',
    letterSpacing: 0.12,
    textTransform: 'uppercase',
    marginTop: 4,
  },
  chartFrame: {
    borderRadius: 8,
    overflow: 'hidden',
  },
  legend: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 6,
  },
  legendRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    maxWidth: '48%',
  },
  legendSwatch: {
    width: 8,
    height: 8,
    borderRadius: 2,
  },
  legendText: {
    fontSize: 11,
    fontWeight: '500',
    flexShrink: 1,
  },
  sample: {
    fontSize: 10,
    lineHeight: 14,
    marginTop: 2,
  },
  wait: {
    fontSize: 11,
    fontStyle: 'italic',
  },
  shareCard: {
    marginTop: 10,
    padding: 12,
    borderRadius: 10,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  shareTitle: {
    fontSize: 13,
    fontWeight: '700',
  },
  shareBody: {
    fontSize: 11,
    lineHeight: 16,
  },
  shareUrl: {
    fontSize: 11,
    fontFamily: Platform.select({ web: 'ui-monospace, SFMono-Regular, Menlo, monospace', default: undefined }),
    lineHeight: 16,
  },
  copyBtn: {
    alignSelf: 'flex-start',
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 8,
  },
  copyBtnText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '600',
  },
});
