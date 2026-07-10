import { ChevronDown, ChevronUp } from 'lucide-react-native';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  LayoutAnimation,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  UIManager,
  View,
} from 'react-native';
import Svg, { Circle, G } from 'react-native-svg';
import FadeOvalShadow, { fadeOvalGroundColor } from './ui/FadeOvalShadow';
import { BlurChrome } from './ui/BlurChrome';
import { useAppUiLocale } from '../contexts/AppUiLocaleContext';
import { subscribeAccountTrustRefresh } from '../lib/accountTrustEvents';
import { fetchAccountTrust, refreshAccountTrust, type AccountTrustSnapshot } from '../lib/accountTrustApi';
import type { ShellTheme } from '../lib/shellTheme';

import { BRAND_STATUS_MASCOT } from '../lib/brandAssets';

const STATUS_MASCOT = BRAND_STATUS_MASCOT;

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

/** `#229ED9` or `#abc` → rgba for branded review slice / shadows. */
function accentAlpha(hex: string, alpha: number): string {
  const raw = hex.replace('#', '').trim();
  const full =
    raw.length === 3
      ? raw
          .split('')
          .map((c) => c + c)
          .join('')
      : raw.slice(0, 6);
  const n = Number.parseInt(full, 16);
  if (!Number.isFinite(n)) return `rgba(34, 158, 217, ${alpha})`;
  const r = (n >> 16) & 255;
  const g = (n >> 8) & 255;
  const b = n & 255;
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

function StatusPie({
  healthPct,
  healthColor,
  dangerColor,
  trackColor,
  size = 112,
}: {
  healthPct: number;
  healthColor: string;
  dangerColor: string;
  trackColor: string;
  size?: number;
}) {
  const cx = size / 2;
  const cy = size / 2;
  const ringW = 11;
  const midR = size / 2 - ringW - 3;
  const C = 2 * Math.PI * midR;
  const pct = Math.max(0, Math.min(100, healthPct));
  const segGap = pct > 0 && pct < 100 ? 5 : 0;
  const healthLen = Math.max(0, (pct / 100) * C - (pct < 100 && pct > 0 ? segGap : 0));
  const reviewLen = Math.max(0, C - (pct / 100) * C - (pct > 0 && pct < 100 ? segGap : 0));
  const reviewOffset = healthLen + (pct > 0 && pct < 100 ? segGap : 0);

  return (
    <Svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <G rotation="-90" origin={`${cx}, ${cy}`}>
        <Circle cx={cx} cy={cy} r={midR} stroke={trackColor} strokeWidth={ringW} fill="none" />
        {reviewLen > 0.5 ? (
          <Circle
            cx={cx}
            cy={cy}
            r={midR}
            stroke={dangerColor}
            strokeWidth={ringW}
            fill="none"
            strokeDasharray={`${reviewLen} ${C - reviewLen}`}
            strokeDashoffset={-reviewOffset}
            strokeLinecap="round"
          />
        ) : null}
        {healthLen > 0.5 ? (
          <Circle
            cx={cx}
            cy={cy}
            r={midR}
            stroke={healthColor}
            strokeWidth={ringW}
            fill="none"
            strokeDasharray={`${healthLen} ${C - healthLen}`}
            strokeLinecap="round"
          />
        ) : null}
      </G>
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

type StatusPalette = {
  blurTint: 'light' | 'dark';
  glassBg: string;
  glassBorder: string;
  glassSheen: string;
  health: string;
  review: string;
  track: string;
  pillTrust: string;
  pillReview: string;
};

function statusPalette(theme: ShellTheme): StatusPalette {
  const dark = theme.mode === 'dark';
  return {
    blurTint: dark ? 'dark' : 'light',
    glassBg: dark ? 'rgba(19, 19, 22, 0.68)' : 'rgba(255, 255, 255, 0.58)',
    glassBorder: theme.borderSubtle,
    glassSheen: dark ? 'rgba(255, 255, 255, 0.07)' : 'rgba(255, 255, 255, 0.92)',
    health: theme.accent,
    review: accentAlpha(theme.accent, dark ? 0.4 : 0.36),
    track: theme.accentSoft,
    pillTrust: theme.accentSoft,
    pillReview: accentAlpha(theme.accent, 0.1),
  };
}

function pieSegmentColors(theme: ShellTheme, pressed: boolean) {
  return {
    health: theme.accent,
    danger: accentAlpha(theme.accent, pressed ? 0.55 : 0.32),
    track: accentAlpha(theme.accent, theme.mode === 'dark' ? 0.14 : 0.1),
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

  useEffect(() => {
    return subscribeAccountTrustRefresh(() => {
      void load();
    });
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

  const palette = useMemo(() => statusPalette(theme), [theme]);
  const [piePressed, setPiePressed] = useState(false);
  const pieFill = useMemo(() => pieSegmentColors(theme, piePressed), [theme, piePressed]);
  const shadowColor = useMemo(() => fadeOvalGroundColor(theme), [theme]);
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
      <Text style={[styles.sectionLabel, { color: theme.textMuted }]}>{t('pref.circleStatus.section')}</Text>
      <BlurChrome
        intensity={theme.mode === 'dark' ? 52 : 72}
        tint={palette.blurTint}
        style={[
          styles.glassCard,
          {
            backgroundColor: palette.glassBg,
            borderColor: palette.glassBorder,
          },
          theme.mode === 'light' && Platform.OS === 'web'
            ? ({ backdropFilter: 'blur(20px)' } as object)
            : {},
        ]}
      >
        <View style={[styles.glassSheen, { backgroundColor: palette.glassSheen }]} pointerEvents="none" />
        <View style={styles.heroBlock}>
          <View style={styles.heroHeader}>
            <Text style={[styles.heroTitle, { color: theme.text }]}>{t('pref.circleStatus.heroTitle')}</Text>
            {trustSessionUserId ? (
              <Pressable
                onPress={() => void onRefreshScan()}
                disabled={refreshing}
                style={({ pressed }) => [
                  styles.refreshBtn,
                  {
                    borderColor: palette.glassBorder,
                    backgroundColor: theme.mode === 'dark' ? 'rgba(255,255,255,0.06)' : 'rgba(255,255,255,0.45)',
                  },
                  pressed && { opacity: 0.75 },
                ]}
              >
                {refreshing ? (
                  <ActivityIndicator size="small" color={theme.accent} />
                ) : (
                  <Text style={[styles.refreshBtnText, { color: theme.accent }]}>{t('pref.circleStatus.refreshCta')}</Text>
                )}
              </Pressable>
            ) : null}
          </View>

          <View style={styles.heroRow}>
            <View style={styles.graphicCluster}>
              <Pressable
                accessibilityRole="button"
                accessibilityLabel={t('pref.circleStatus.pieA11y')}
                accessibilityHint={t('pref.circleStatus.pieHint')}
                onPressIn={() => {
                  if (Platform.OS !== 'web') {
                    LayoutAnimation.configureNext(LayoutAnimation.Presets.easeInEaseOut);
                  }
                  setPiePressed(true);
                }}
                onPressOut={() => setPiePressed(false)}
                style={styles.piePressable}
              >
                <FadeOvalShadow
                  width={88}
                  height={18}
                  color={shadowColor}
                  style={styles.pieFadeShadow}
                />
                <View style={[styles.pieRingHost, piePressed && styles.pieRingHostPressed]}>
                  <StatusPie
                    healthPct={healthPct}
                    healthColor={pieFill.health}
                    dangerColor={pieFill.danger}
                    trackColor={pieFill.track}
                    size={112}
                  />
                </View>
              </Pressable>
              <View style={styles.mascotStage}>
                <FadeOvalShadow
                  width={54}
                  height={14}
                  color={shadowColor}
                  style={styles.mascotFadeShadow}
                />
                <Image
                  source={STATUS_MASCOT}
                  style={styles.mascotImg}
                  resizeMode="contain"
                  accessibilityLabel="Circle status mascot"
                />
              </View>
            </View>

            <View style={styles.heroCopy}>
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
            {piePressed ? (
              <View style={[styles.pieDetailRail, { borderColor: palette.glassBorder, backgroundColor: theme.accentSoft }]}>
                <View style={styles.pieDetailRow}>
                  <Text style={[styles.pieDetailPct, { color: theme.accent }]}>{healthPct}%</Text>
                  <Text style={[styles.pieDetailLabel, { color: theme.text }]}>{t('pref.circleStatus.legendHealth')}</Text>
                </View>
                <View style={styles.pieDetailRow}>
                  <Text style={[styles.pieDetailPct, { color: palette.review }]}>{attentionPct}%</Text>
                  <Text style={[styles.pieDetailLabel, { color: bodyMuted }]}>{t('pref.circleStatus.legendDanger')}</Text>
                </View>
              </View>
            ) : null}
            <View style={styles.legendRow}>
              <View style={[styles.legendPill, { backgroundColor: palette.pillTrust, borderColor: palette.glassBorder }]}>
                <View style={[styles.legendSwatch, { backgroundColor: palette.health }]} />
                <Text style={[styles.legendText, { color: theme.text }]}>{t('pref.circleStatus.legendHealth')}</Text>
              </View>
              <View style={[styles.legendPill, { backgroundColor: palette.pillReview, borderColor: palette.glassBorder }]}>
                <View style={[styles.legendSwatch, { backgroundColor: palette.review }]} />
                <Text style={[styles.legendText, { color: bodyMuted }]}>{t('pref.circleStatus.legendDanger')}</Text>
              </View>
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
          borderColor={palette.glassBorder}
        >
          <Text style={[styles.detailPara, { color: theme.text }]}>{shadowBody}</Text>
        </AccordionRow>

        <AccordionRow
          theme={theme}
          expanded={open === 'blocks'}
          onToggle={() => toggle('blocks')}
          title={t('pref.circleStatus.blocksTitle')}
          subtitle={(useLive ? t('pref.circleStatus.blocksSubLive') : t('pref.circleStatus.blocksSub')).replace(
            '{n}',
            String(blocksCount),
          )}
          borderColor={palette.glassBorder}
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
          borderColor={palette.glassBorder}
          isLast
        >
          {scanMeta ? (
            <Text style={[styles.scanMeta, { color: theme.textMuted }]}>{scanMeta}</Text>
          ) : null}
          <Text style={[styles.detailPara, { color: theme.text, marginTop: scanMeta ? 8 : 0 }]}>{securityExpandedBody}</Text>
        </AccordionRow>
      </BlurChrome>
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
  glassCard: {
    borderRadius: 18,
    overflow: 'hidden',
    marginBottom: 14,
    borderWidth: 1,
  },
  glassSheen: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 1,
    zIndex: 1,
  },
  heroBlock: {
    paddingHorizontal: 14,
    paddingTop: 12,
    paddingBottom: 8,
  },
  heroHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    marginBottom: 12,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  graphicCluster: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    flexShrink: 0,
  },
  piePressable: {
    width: 118,
    height: 124,
    alignItems: 'center',
    justifyContent: 'flex-end',
    flexShrink: 0,
  },
  pieFadeShadow: {
    position: 'absolute',
    bottom: 4,
    alignSelf: 'center',
  },
  pieRingHost: {
    width: 112,
    height: 112,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 6,
  },
  pieRingHostPressed: {
    transform: [{ scale: 1.04 }],
  },
  mascotStage: {
    width: 60,
    height: 82,
    marginLeft: -8,
    marginBottom: 4,
    alignItems: 'center',
    justifyContent: 'flex-end',
  },
  mascotFadeShadow: {
    position: 'absolute',
    bottom: 6,
    alignSelf: 'center',
    zIndex: 0,
  },
  mascotImg: {
    width: 64,
    height: 64,
    marginBottom: 8,
    zIndex: 1,
  },
  heroCopy: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'center',
  },
  heroTitle: { fontSize: 17, fontWeight: '800', letterSpacing: -0.35, flex: 1 },
  refreshBtn: {
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
  },
  refreshBtnText: { fontSize: 12, fontWeight: '700' },
  inlineLoad: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 6 },
  heroSub: { marginTop: 0, fontSize: 13, fontWeight: '500', lineHeight: 19 },
  pieDetailRail: {
    marginTop: 10,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  pieDetailRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 8,
  },
  pieDetailPct: {
    fontSize: 24,
    fontWeight: '800',
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
    minWidth: 52,
  },
  pieDetailLabel: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.3,
    textTransform: 'uppercase',
  },
  legendRow: { flexDirection: 'column', gap: 6, marginTop: 10 },
  legendPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: 10,
    alignSelf: 'flex-start',
    borderWidth: StyleSheet.hairlineWidth,
  },
  legendSwatch: { width: 8, height: 8, borderRadius: 999 },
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
