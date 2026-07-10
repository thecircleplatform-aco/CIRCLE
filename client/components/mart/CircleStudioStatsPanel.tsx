import React, { useEffect, useState } from 'react';
import { ActivityIndicator, StyleSheet, Text, View } from 'react-native';

import type { CircleStudioStatsSnapshot } from '../../lib/circleStudioStats';
import { loadStudioStats } from '../../lib/circleStudioStats';

type Props = {
  userId: string;
  darkMode?: boolean;
};

function StatBar({
  label,
  value,
  max,
  accent,
  darkMode,
  status,
}: {
  label: string;
  value: number;
  max: number;
  accent: string;
  darkMode: boolean;
  status: string;
}) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  const track = darkMode ? 'rgba(255,255,255,0.08)' : 'rgba(15,23,42,0.08)';
  const text = darkMode ? '#f1f5f9' : '#0f172a';
  const muted = darkMode ? '#94a3b8' : '#64748b';

  return (
    <View style={styles.statBlock}>
      <View style={styles.statHead}>
        <Text style={[styles.statLabel, { color: text }]}>{label}</Text>
        <Text style={[styles.statValue, { color: muted }]}>
          {value} built · {Math.max(0, max - value)} left
        </Text>
      </View>
      <View style={[styles.track, { backgroundColor: track }]}>
        <View style={[styles.fill, { width: `${pct}%`, backgroundColor: accent }]} />
      </View>
      <Text style={[styles.statStatus, { color: muted }]}>{status}</Text>
    </View>
  );
}

export function CircleStudioStatsPanel({ userId, darkMode = false }: Props) {
  const [stats, setStats] = useState<CircleStudioStatsSnapshot | null>(null);

  useEffect(() => {
    let cancelled = false;
    void loadStudioStats(userId).then((s) => {
      if (!cancelled) setStats(s);
    });
    return () => {
      cancelled = true;
    };
  }, [userId]);

  if (!stats) {
    return <ActivityIndicator style={styles.loader} />;
  }

  const circlesLeft = Math.max(0, stats.circlesLimit - stats.circlesBuilt);
  const miniLeft = Math.max(0, stats.miniCirclesLimit - stats.miniCirclesBuilt);

  return (
    <View style={styles.wrap}>
      <StatBar
        label="Circles"
        value={stats.circlesBuilt}
        max={stats.circlesLimit}
        accent="#2481CC"
        darkMode={darkMode}
        status={`${stats.circlesPublished} published · ${circlesLeft} slots remaining`}
      />
      <StatBar
        label="Mini Circles"
        value={stats.miniCirclesBuilt}
        max={stats.miniCirclesLimit}
        accent="#7c3aed"
        darkMode={darkMode}
        status={`${stats.miniCirclesLive} live · ${miniLeft} slots remaining`}
      />
      <View style={styles.summaryRow}>
        <View style={[styles.summaryChip, darkMode && styles.summaryChipDark]}>
          <Text style={[styles.summaryNum, { color: '#2481CC' }]}>{stats.circlesBuilt}</Text>
          <Text style={[styles.summaryLbl, darkMode && styles.summaryLblDark]}>Built Circles</Text>
        </View>
        <View style={[styles.summaryChip, darkMode && styles.summaryChipDark]}>
          <Text style={[styles.summaryNum, { color: '#7c3aed' }]}>{stats.miniCirclesBuilt}</Text>
          <Text style={[styles.summaryLbl, darkMode && styles.summaryLblDark]}>Built Mini</Text>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: 14, paddingVertical: 4 },
  loader: { marginVertical: 12 },
  statBlock: { gap: 6 },
  statHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  statLabel: { fontSize: 14, fontWeight: '800' },
  statValue: { fontSize: 12.5, fontWeight: '600' },
  track: {
    height: 8,
    borderRadius: 999,
    overflow: 'hidden',
  },
  fill: {
    height: '100%',
    borderRadius: 999,
  },
  statStatus: {
    fontSize: 12,
    fontWeight: '500',
  },
  summaryRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 4,
  },
  summaryChip: {
    flex: 1,
    borderRadius: 12,
    backgroundColor: 'rgba(36,129,204,0.08)',
    paddingVertical: 10,
    alignItems: 'center',
    gap: 2,
  },
  summaryChipDark: {
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
  summaryNum: {
    fontSize: 22,
    fontWeight: '800',
  },
  summaryLbl: {
    fontSize: 11.5,
    fontWeight: '600',
    color: '#64748b',
  },
  summaryLblDark: {
    color: '#94a3b8',
  },
});
