import React from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import { Shield, TrendingUp, User, Users } from 'lucide-react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleContext } from '../../lib/circleSpacesApi';

type Props = {
  dossier: Pick<
    CircleContext,
    'owner' | 'admins' | 'foundedAt' | 'ageRestriction' | 'securityLevel' | 'growth' | 'memberCount'
  >;
};

function formatDate(ts: number | undefined): string {
  if (!ts) return '—';
  try {
    return new Date(ts).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' });
  } catch {
    return '—';
  }
}

function growthLabelKey(label: string): string {
  const k = label.toLowerCase();
  if (k === 'surge' || k === 'fast' || k === 'slow' || k === 'steady') return `explore.circles.info.growth.${k}`;
  return 'explore.circles.info.growth.steady';
}

export default function CircleInfoDossier({ dossier }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const growthKey = growthLabelKey(dossier.growth?.label || 'steady');

  return (
    <View style={[styles.shell, { backgroundColor: theme.surface, borderColor: theme.borderSubtle }]}>
      <Text style={[styles.title, { color: theme.text }]}>{t('explore.circles.info.dossierTitle')}</Text>

      <View style={styles.row}>
        <User size={16} color={theme.accent} strokeWidth={2.2} />
        <View style={styles.rowBody}>
          <Text style={[styles.label, { color: theme.textMuted }]}>{t('explore.circles.info.owner')}</Text>
          {dossier.owner ? (
            <View style={styles.personRow}>
              {dossier.owner.avatarUrl ? (
                <Image source={{ uri: dossier.owner.avatarUrl }} style={styles.avatar} />
              ) : (
                <View style={[styles.avatar, styles.avatarPh, { backgroundColor: theme.accentSoft }]}>
                  <Text style={{ color: theme.accent, fontWeight: '800' }}>
                    {(dossier.owner.displayName || 'O').slice(0, 1)}
                  </Text>
                </View>
              )}
              <Text style={[styles.value, { color: theme.text }]}>{dossier.owner.displayName}</Text>
            </View>
          ) : (
            <Text style={[styles.value, { color: theme.textMuted }]}>{t('explore.circles.info.ownerUnset')}</Text>
          )}
        </View>
      </View>

      <View style={styles.row}>
        <Users size={16} color={theme.accent} strokeWidth={2.2} />
        <View style={styles.rowBody}>
          <Text style={[styles.label, { color: theme.textMuted }]}>{t('explore.circles.info.admins')}</Text>
          {(dossier.admins || []).length === 0 ? (
            <Text style={[styles.value, { color: theme.textMuted }]}>{t('explore.circles.info.adminsEmpty')}</Text>
          ) : (
            (dossier.admins || []).map((a) => (
              <View key={a.userId} style={styles.adminLine}>
                <Text style={[styles.value, { color: theme.text }]} numberOfLines={1}>
                  {a.displayName}
                </Text>
                <Text style={[styles.badge, { color: theme.textMuted }]}>{a.badgeLabel}</Text>
              </View>
            ))
          )}
        </View>
      </View>

      <View style={styles.statGrid}>
        <View style={[styles.stat, { backgroundColor: theme.inputBg }]}>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>{t('explore.circles.info.founded')}</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>{formatDate(dossier.foundedAt)}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: theme.inputBg }]}>
          <Shield size={14} color={theme.accent} strokeWidth={2.2} />
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>{t('explore.circles.info.security')}</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>{dossier.securityLevel || 'standard'}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: theme.inputBg }]}>
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>{t('explore.circles.info.age')}</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>{dossier.ageRestriction || 'none'}</Text>
        </View>
        <View style={[styles.stat, { backgroundColor: theme.inputBg }]}>
          <TrendingUp size={14} color={theme.accent} strokeWidth={2.2} />
          <Text style={[styles.statLabel, { color: theme.textMuted }]}>{t('explore.circles.info.growth')}</Text>
          <Text style={[styles.statValue, { color: theme.text }]}>{t(growthKey)}</Text>
          {dossier.growth ? (
            <Text style={[styles.statSub, { color: theme.textMuted }]}>
              +{dossier.growth.members30d} / 30d · {dossier.growth.pct30d}%
            </Text>
          ) : null}
        </View>
      </View>

      <Text style={[styles.members, { color: theme.textMuted }]}>
        {t('explore.circles.memberCount').replace('{count}', String(dossier.memberCount ?? 0))}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  shell: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 14,
    gap: 12,
    marginBottom: 12,
  },
  title: { fontSize: 15, fontWeight: '800', letterSpacing: -0.2 },
  row: { flexDirection: 'row', alignItems: 'flex-start', gap: 10 },
  rowBody: { flex: 1, minWidth: 0, gap: 6 },
  label: { fontSize: 11, fontWeight: '800', letterSpacing: 0.8, textTransform: 'uppercase' },
  value: { fontSize: 14, fontWeight: '700' },
  personRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  avatar: { width: 32, height: 32, borderRadius: 16 },
  avatarPh: { alignItems: 'center', justifyContent: 'center' },
  adminLine: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  badge: { fontSize: 12, fontWeight: '600' },
  statGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  stat: {
    width: '48%',
    minWidth: 140,
    flexGrow: 1,
    borderRadius: 10,
    padding: 10,
    gap: 4,
  },
  statLabel: { fontSize: 10, fontWeight: '800', letterSpacing: 0.6, textTransform: 'uppercase' },
  statValue: { fontSize: 14, fontWeight: '800' },
  statSub: { fontSize: 11, fontWeight: '600' },
  members: { fontSize: 12, fontWeight: '600', textAlign: 'center' },
});
