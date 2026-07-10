import { Image } from 'expo-image';
import { Shield } from 'lucide-react-native';
import React, { useMemo } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import type { CircleCatalogItem, CircleCatalogKind } from '../../lib/circleCatalogApi';
import { miniCircleVisual } from '../../lib/martMiniCircleCatalog';
import { miniCircleCoverImageSource } from '../../lib/martMiniCircleAssets';
import { OFFICIAL_PUBLISHER_FALLBACK } from '../../lib/officialPublisher';
import { ChannelVerifiedBadge } from '../circle/ChannelVerifiedBadge';
import { MiniCircleKindIcon } from './MiniCircleKindIcon';
import { MiniCirclePublisherRow } from './MiniCirclePublisherRow';
import type { VerificationStarVariant } from '../../lib/verificationStarTypes';

type Props = {
  item: CircleCatalogItem;
  installed: boolean;
  busy?: boolean;
  onPress: () => void;
  compact?: boolean;
};

function KindIcon({ kind, color, size }: { kind: CircleCatalogKind; color: string; size: number }) {
  return <MiniCircleKindIcon kind={kind} color={color} size={size} />;
}

export default function MartMiniCircleCard({ item, installed, busy, onPress, compact = false }: Props) {
  const { theme } = useShellTheme();
  const visual = useMemo(() => miniCircleVisual(item.kind), [item.kind]);
  const coverSource = useMemo(() => miniCircleCoverImageSource(item), [item]);
  const hasPhotoCover = Boolean(item.bannerUrl?.trim() && !item.bannerUrl.startsWith('mart:')) || typeof coverSource === 'number';
  const verificationVariant = (item.verificationVariant ||
    OFFICIAL_PUBLISHER_FALLBACK.verificationVariant) as VerificationStarVariant;
  const publisherName =
    item.publisherDisplayName?.trim() || OFFICIAL_PUBLISHER_FALLBACK.publisherDisplayName;

  return (
    <Pressable
      onPress={onPress}
      disabled={busy}
      style={({ pressed }) => [
        styles.card,
        {
          borderColor: theme.border,
          backgroundColor: theme.card,
          opacity: pressed ? 0.94 : 1,
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={installed ? `Open ${item.title}` : `Get ${item.title}`}
    >
      <View style={[styles.coverWrap, compact && styles.coverWrapCompact]}>
        {hasPhotoCover ? (
          <Image
            source={coverSource}
            style={styles.cover}
            contentFit="cover"
            transition={120}
            cachePolicy="memory-disk"
          />
        ) : (
          <View
            style={[
              styles.cover,
              {
                backgroundColor: visual.coverGradient[0],
              },
            ]}
          >
            <View style={[styles.coverGlow, { backgroundColor: visual.coverGradient[1] }]} />
            <View style={[styles.coverIconRing, { borderColor: 'rgba(255,255,255,0.35)' }]}>
              <KindIcon kind={item.kind} color="#f8fafc" size={compact ? 28 : 34} />
            </View>
            {item.kind === 'web_console' ? (
              <View style={styles.secureChip}>
                <Shield color="#f8fafc" size={11} strokeWidth={2.4} />
                <Text style={styles.secureChipText}>Secure links</Text>
              </View>
            ) : null}
          </View>
        )}
        <View style={styles.coverBadge}>
          <Text style={styles.badgeText}>Free</Text>
        </View>
        {installed ? (
          <View style={[styles.installedPill, { backgroundColor: visual.accent }]}>
            <Text style={styles.installedText}>Installed</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.body, compact && styles.bodyCompact]}>
        <View style={styles.titleRow}>
          <View style={[styles.iconWell, { backgroundColor: visual.accentSoft }]}>
            <KindIcon kind={item.kind} color={visual.accent} size={18} />
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <View style={styles.titleBadgeRow}>
              <Text style={[styles.title, { color: theme.text }]} numberOfLines={2}>
                {item.title}
              </Text>
              {!compact ? <ChannelVerifiedBadge size={16} variant={verificationVariant} /> : null}
            </View>
            {!compact ? (
              <Text style={[styles.kind, { color: theme.textMuted }]} numberOfLines={1}>
                Mini-Circle · {visual.tag}
              </Text>
            ) : null}
          </View>
          <View
            style={[
              styles.cta,
              {
                backgroundColor: installed ? theme.surface : visual.accent,
                borderColor: theme.border,
              },
            ]}
          >
            {busy ? (
              <ActivityIndicator size="small" color={installed ? visual.accent : '#fff'} />
            ) : (
              <Text
                style={{
                  color: installed ? visual.accent : '#fff',
                  fontWeight: '800',
                  fontSize: 13,
                }}
              >
                {installed ? 'Open' : 'Get'}
              </Text>
            )}
          </View>
        </View>
        {!compact ? (
          <Text style={[styles.description, { color: theme.textMuted }]} numberOfLines={2}>
            {item.description}
          </Text>
        ) : null}
        {!compact ? (
          <MiniCirclePublisherRow
            displayName={publisherName}
            verificationVariant={verificationVariant}
            compact
          />
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 16,
    overflow: 'hidden',
    flex: 1,
    minWidth: 0,
  },
  coverWrap: {
    width: '100%',
    aspectRatio: 4 / 3,
    backgroundColor: '#0f172a',
  },
  coverWrapCompact: {
    aspectRatio: 16 / 11,
  },
  cover: {
    width: '100%',
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coverGlow: {
    position: 'absolute',
    width: '120%',
    height: '70%',
    bottom: -20,
    borderRadius: 999,
    opacity: 0.55,
  },
  coverIconRing: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.35)',
  },
  secureChip: {
    position: 'absolute',
    bottom: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 999,
  },
  secureChipText: {
    color: '#f8fafc',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  coverBadge: {
    position: 'absolute',
    top: 12,
    left: 12,
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  badgeText: {
    color: '#f8fafc',
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.3,
  },
  kindPill: {
    position: 'absolute',
    top: 12,
    right: 12,
    borderRadius: 999,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  kindPillText: {
    color: '#f8fafc',
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  installedPill: {
    position: 'absolute',
    bottom: 12,
    right: 12,
    borderRadius: 999,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  installedText: {
    fontSize: 11,
    fontWeight: '800',
    color: '#fff',
  },
  body: {
    padding: 14,
    gap: 8,
  },
  bodyCompact: {
    padding: 12,
    gap: 6,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  titleBadgeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexWrap: 'wrap',
    flex: 1,
    minWidth: 0,
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    fontSize: 16,
    fontWeight: '800',
    lineHeight: 20,
    flexShrink: 1,
  },
  kind: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  description: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '500',
  },
  cta: {
    minWidth: 56,
    minHeight: 34,
    borderRadius: 999,
    paddingHorizontal: 14,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
});
