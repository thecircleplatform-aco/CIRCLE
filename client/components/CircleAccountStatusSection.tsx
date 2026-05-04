import { ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { fetchAccountTrust, refreshAccountTrust, type AccountTrustSnapshot } from '../lib/accountTrustApi';
import type { ShellTheme } from '../lib/shellTheme';

if (Platform.OS === 'android' && UIManager.setLayoutAnimationEnabledExperimental) {
  UIManager.setLayoutAnimationEnabledExperimental(true);
}

type ExpandKey = 'shadow' | 'blocks' | 'security';

function fnv1a32(input: string): number {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619) >>> 0;
  }
  return h >>> 0;
}

/** Fallback when signed out or API fails — stable from seed. */
export function deriveCircleStatusDemo(seed: string | null | undefined) {
  const s = seed && seed.trim().length > 0 ? seed.trim() : 'circle-guest';
  const h = fnv1a32(s);
  const health = 56 + (h % 36);
  const danger = 100 - health;
  const shadowPct = 3 + (h % 14);
  const blocks = h % 9;
  return { health, danger, shadowPct, blocks };
}

function pieSlicePath(cx: number, cy: number, r: number, startRad: number, endRad: number): string {
  const x1 = cx + r * Math.cos(startRad);
  const y1 = cy + r * Math.sin(startRad);
  const x2 = cx + r * Math.cos(endRad);
  const y2 = cy + r * Math.sin(endRad);
  const large = endRad - startRad > Math.PI ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${large} 1 ${x2} ${y2} Z`;
}

function StatusPie({ healthPct, healthColor, dangerColor }: { healthPct: number; healthColor: string; dangerColor: string }) {
  const size = 88;
  const cx = size / 2;
  const cy = size / 2;
  const r = size / 2 - 4;
  const start = -Math.PI / 2;
  const split = start + (Math.max(0, Math.min(100, healthPct)) / 100) * 2 * Math.PI;
  const end = start + 2 * Math.PI;
  const dHealth = pieSlicePath(cx, cy, r, start, split);
  const dDanger = pieSlicePath(cx, cy, r, split, end);
  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <Path d={dHealth} fill={healthColor} />
      <Path d={dDanger} fill={dangerColor} />
    </Svg>
  );
}

function AccordionRow({
  theme,
  expanded,
  onToggle,
  title,
  subtitle,
  children,
  isLast,
  borderColor,
}: {
  theme: ShellTheme;
  expanded: boolean;
  onToggle: () => void;
  title: string;
  subtitle: string;
  children: React.ReactNode;
  isLast?: boolean;
  borderColor: string;
}) {
  return (
    <View style={[styles.accWrap, !isLast && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: borderColor }]}>
      <Pressable
        onPress={() => {
          if (Platform.OS !== 'web') {
            LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
          }
          onToggle();
        }}
        style={({ pressed }) => [styles.accHead, pressed && { opacity: 0.9 }]}
      >
        <View style={styles.accHeadText}>
          <Text style={[styles.accTitle, { color: theme.text }]}>{title}</Text>
          <Text style={[styles.accSub, { color: theme.textMuted }]} numberOfLines={expanded ? 8 : 2}>
            {subtitle}
          </Text>
        </View>
        {expanded ? (
          <ChevronUp size={20} color={theme.profileChevron} strokeWidth={2} />
        ) : (
          <ChevronDown size={20} color={theme.profileChevron} strokeWidth={2} />
        )}
      </Pressable>
      {expanded ? <View style={styles.accBody}>{children}</View> : null}
    </View>
  );
}

function pieColors(theme: ShellTheme) {
  if (theme.mode === 'dark') {
    return {
      health: '#38bdf8',
      danger: '#f472b6',
      track: 'rgba(148, 163, 184, 0.22)',
    };
  }
  return {
    health: '#0284c7',
    danger: '#db2777',
    track: 'rgba(15, 23, 42, 0.08)',
  };
}

export type CircleAccountStatusSectionProps = {
  theme: ShellTheme;
  /** Used when signed out or request fails. */
  accountSeed?: string | null;
  /** Signed-in user id for `/api/me/account-trust`. */
  trustSessionUserId?: string | null;
};

export function CircleAccountStatusSection({ theme, accountSeed, trustSessionUserId }: CircleAccountStatusSectionProps) {
  const { t } = useAppUiLocale();
  const demo = useMemo(() => deriveCircleStatusDemo(accountSeed), [accountSeed]);
  const [live, setLive] = useState<AccountTrustSnapshot | null>(null);
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const uid = trustSessionUserId?.trim();
    if (!uid) {
      setLive(null);
      setError(null);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      setLive(await fetchAccountTrust(uid));
    } catch (e) {
      setLive(null);
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setLoading(false);
    }
  }, [trustSessionUserId]);

  useEffect(() => {
    void load();
  }, [load]);

  const onRefreshScan = useCallback(async () => {
    const uid = trustSessionUserId?.trim();
    if (!uid) return;
    setRefreshing(true);
    setError(null);
    try {
      setLive(await refreshAccountTrust(uid));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setRefreshing(false);
    }
  }, [trustSessionUserId]);

  const useLive = Boolean(trustSessionUserId?.trim() && live);
  const healthPct = useLive ? live!.healthPercent : demo.health;
  const attentionPct = useLive ? live!.attentionPercent : demo.danger;
  const shadowPct = useLive ? live!.shadowRelativeRisk : demo.shadowPct;
  const blocksCount = useLive ? live!.blockedByCount : demo.blocks;

  const [open, setOpen] = useState<ExpandKey | null>(null);

  const toggle = (key: ExpandKey) => {
    if (Platform.OS !== 'web') {
      LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
    }
    setOpen((prev) => (prev === key ? null : key));
  };

  const { health: healthColor, danger: dangerColor } = pieColors(theme);
  const bodyMuted = theme.textMuted;

  const shadowBody = t('pref.circleStatus.shadowBody');
  const blocksBody = useLive ? t('pref.circleStatus.blocksBodyLive') : t('pref.circleStatus.blocksBody');
  const securityExpandedBody = useLive
    ? live?.securityScanSummary?.trim() ||
      (live?.lastSecurityScanAt ? t('pref.circleStatus.securityStale') : t('pref.circleStatus.securityNone'))
    : t('pref.circleStatus.securityBody');

  const scanMeta =
    useLive && live?.lastSecurityScanAt
      ? t('pref.circleStatus.scanMeta').replace('{ts}', new Date(live.lastSecurityScanAt).toLocaleString())
      : '';

  return (
    <>
      <Text style={[styles.sectionLabel, { color: theme.accent }]}>{t('pref.circleStatus.section')}</Text>
      <View
        style={[
          styles.card,
          {
            backgroundColor: theme.surface,
            borderColor: theme.mode === 'dark' ? theme.borderSubtle : 'transparent',
            borderWidth: theme.mode === 'dark' ? StyleSheet.hairlineWidth : 0,
          },
          theme.mode === 'light' && Platform.OS === 'web'
            ? { boxShadow: '0 1px 6px rgba(15, 23, 42, 0.06)' }
            : theme.mode === 'light'
              ? {
                  shadowColor: '#0f172a',
                  shadowOffset: { width: 0, height: 1 },
                  shadowOpacity: 0.06,
                  shadowRadius: 6,
                  elevation: 2,
                }
              : {},
        ]}
      >
        <View style={styles.heroRow}>
          <StatusPie healthPct={healthPct} healthColor={healthColor} dangerColor={dangerColor} />
          <View style={styles.heroCopy}>
            <View style={styles.heroTitleRow}>
              <Text style={[styles.heroTitle, { color: theme.text }]}>{t('pref.circleStatus.heroTitle')}</Text>
              {trustSessionUserId ? (
                <Pressable
                  onPress={() => void onRefreshScan()}
                  disabled={refreshing}
                  style={({ pressed }) => [styles.refreshBtn, pressed && { opacity: 0.75 }]}
                >
                  {refreshing ? (
                    <ActivityIndicator size="small" color={theme.accent} />
                  ) : (
                    <Text style={[styles.refreshBtnText, { color: theme.accent }]}>{t('pref.circleStatus.refreshCta')}</Text>
                  )}
                </Pressable>
              ) : null}
            </View>
            {loading ? (
              <View style={styles.inlineLoad}>
                <ActivityIndicator size="small" color={theme.accent} />
                <Text style={[styles.heroSub, { color: theme.textMuted }]}>{t('pref.circleStatus.loading')}</Text>
              </View>
            ) : (
              <Text style={[styles.heroSub, { color: theme.textMuted }]}>
                {t('pref.circleStatus.heroSub')
                  .replace('{health}', String(healthPct))
                  .replace('{danger}', String(attentionPct))}
              </Text>
            )}
            <View style={styles.legendRow}>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: healthColor }]} />
                <Text style={[styles.legendText, { color: bodyMuted }]}>{t('pref.circleStatus.legendHealth')}</Text>
              </View>
              <View style={styles.legendItem}>
                <View style={[styles.legendSwatch, { backgroundColor: dangerColor }]} />
                <Text style={[styles.legendText, { color: bodyMuted }]}>{t('pref.circleStatus.legendDanger')}</Text>
              </View>
            </View>
          </View>
        </View>
        <Text style={[styles.disclaimer, { color: theme.textMuted }]}>
          {useLive ? t('pref.circleStatus.disclaimerLive') : error ? `${t('pref.circleStatus.offlineHint')} ${error}` : t('pref.circleStatus.disclaimer')}
        </Text>

        <AccordionRow
          theme={theme}
          expanded={open === 'shadow'}
          onToggle={() => toggle('shadow')}
          title={t('pref.circleStatus.shadowTitle')}
          subtitle={t('pref.circleStatus.shadowSub').replace('{pct}', String(shadowPct))}
          borderColor={theme.borderSubtle}
        >
          <Text style={[styles.detailPara, { color: theme.text }]}>{shadowBody}</Text>
        </AccordionRow>

        <AccordionRow
          theme={theme}
          expanded={open === 'blocks'}
          onToggle={() => toggle('blocks')}
          title={t('pref.circleStatus.blocksTitle')}
          subtitle={t('pref.circleStatus.blocksSubLive').replace('{n}', String(blocksCount))}
          borderColor={theme.borderSubtle}
        >
          <Text style={[styles.detailPara, { color: theme.text }]}>{blocksBody}</Text>
        </AccordionRow>

        <AccordionRow
          theme={theme}
          expanded={open === 'security'}
          onToggle={() => toggle('security')}
          title={t('pref.circleStatus.securityTitle')}
          subtitle={
            useLive && live?.lastSecurityScanAt
              ? t('pref.circleStatus.securitySubLive')
              : t('pref.circleStatus.securitySub')
          }
          borderColor={theme.borderSubtle}
          isLast
        >
          {scanMeta ? (
            <Text style={[styles.scanMeta, { color: theme.textMuted }]}>{scanMeta}</Text>
          ) : null}
          <Text style={[styles.detailPara, { color: theme.text, marginTop: scanMeta ? 8 : 0 }]}>{securityExpandedBody}</Text>
        </AccordionRow>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  sectionLabel: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
    marginBottom: 6,
    marginLeft: 2,
  },
  card: {
    borderRadius: 8,
    overflow: 'hidden',
    marginBottom: 14,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 8,
  },
  heroCopy: { flex: 1, minWidth: 0 },
  heroTitleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  heroTitle: { fontSize: 16, fontWeight: '700', letterSpacing: -0.2, flex: 1 },
  refreshBtn: { paddingVertical: 4, paddingHorizontal: 8 },
  refreshBtnText: { fontSize: 12, fontWeight: '700' },
  inlineLoad: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  heroSub: { marginTop: 6, fontSize: 13, fontWeight: '500', lineHeight: 18 },
  legendRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 10 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  legendSwatch: { width: 10, height: 10, borderRadius: 3 },
  legendText: { fontSize: 12, fontWeight: '600' },
  disclaimer: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 15,
    paddingHorizontal: 14,
    paddingBottom: 10,
  },
  scanMeta: { fontSize: 12, fontWeight: '600', lineHeight: 16 },
  accWrap: {},
  accHead: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  accHeadText: { flex: 1, minWidth: 0 },
  accTitle: { fontSize: 15, fontWeight: '600', letterSpacing: -0.15 },
  accSub: { marginTop: 3, fontSize: 12, fontWeight: '500', lineHeight: 16 },
  accBody: { paddingHorizontal: 14, paddingBottom: 12, paddingTop: 0 },
  detailPara: { fontSize: 13, fontWeight: '500', lineHeight: 19 },
});
