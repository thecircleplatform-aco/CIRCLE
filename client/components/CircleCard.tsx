import { Image } from 'expo-image';
import { Info } from 'lucide-react-native';
import { CircleVerifiedBadge } from './circle/CircleVerifiedBadge';
import { isCircleVerified } from '../lib/circleVerified';
import React, { useMemo } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { useCircleLiveSnapshot } from '../contexts/CircleLiveContext';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../lib/circleAvatarUrl';
import type { DiscoverCircle } from '../lib/circleSpacesApi';
import type { ShellTheme } from '../lib/shellTheme';

type Props = {
  item: DiscoverCircle;
  joining: boolean;
  onOpen: () => void;
  onInfoPress?: () => void;
  /** Explore: compact list card + live member count from Socket.IO. */
  showLiveDiscoverStats?: boolean;
};

function formatCount(n: number): string {
  if (!Number.isFinite(n) || n <= 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace('.0M', 'M');
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`.replace('.0K', 'K');
  return String(Math.round(n));
}

function formatLastActivity(ts: number): string {
  if (!ts) return 'New';
  const d = Date.now() - ts;
  if (d < 60_000) return 'Active now';
  if (d < 3_600_000) return `${Math.max(1, Math.floor(d / 60_000))}m ago`;
  if (d < 86_400_000) return `${Math.floor(d / 3_600_000)}h ago`;
  if (d < 7 * 86_400_000) return `${Math.floor(d / 86_400_000)}d ago`;
  return 'Earlier';
}

function cardShadowForMode(mode: 'light' | 'dark') {
  if (Platform.OS === 'web') {
    return mode === 'light'
      ? { boxShadow: '0 2px 12px rgba(15, 23, 42, 0.06)' }
      : { boxShadow: '0 4px 20px rgba(0, 0, 0, 0.35)' };
  }
  if (Platform.OS === 'android') {
    return { elevation: mode === 'light' ? 2 : 4 };
  }
  return {
    shadowColor: '#0f172a',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: mode === 'light' ? 0.06 : 0.25,
    shadowRadius: 8,
  };
}

function themedStyles(theme: ShellTheme) {
  const light = theme.mode === 'light';
  const heroBg = light ? theme.surface2 : '#0b1220';
  const lineMuted = light ? theme.skeletonLine : 'rgba(241, 245, 249, 0.62)';
  const decoOpacity = light ? 0.18 : 0.28;

  return StyleSheet.create({
    card: {
      position: 'relative',
      width: '100%',
      alignSelf: 'stretch',
      aspectRatio: 1.85,
      borderRadius: 16,
      overflow: 'hidden',
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.elevated,
      marginBottom: 14,
      ...cardShadowForMode(theme.mode),
    },
    cardDiscover: {
      position: 'relative',
      width: '100%',
      alignSelf: 'stretch',
      borderRadius: 14,
      borderWidth: 1,
      borderColor: theme.border,
      backgroundColor: theme.elevated,
      borderLeftWidth: 3,
      borderLeftColor: theme.accent,
      marginBottom: 12,
      ...cardShadowForMode(theme.mode),
    },
    discoverInner: {
      paddingHorizontal: 14,
      paddingTop: 13,
      paddingBottom: 14,
      gap: 10,
    },
    discoverTop: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
    },
    discoverAvatar: {
      width: 44,
      height: 44,
      borderRadius: 12,
      borderWidth: 1,
      backgroundColor: theme.avatarFallbackBg,
    },
    discoverTextCol: { flex: 1, minWidth: 0 },
    discoverTitleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 5,
      minWidth: 0,
      flexShrink: 1,
    },
    discoverTitle: {
      color: theme.text,
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: -0.3,
      lineHeight: 22,
      flexShrink: 1,
    },
    discoverSubtitle: {
      marginTop: 3,
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '600',
      lineHeight: 16,
    },
    discoverMetaRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      alignItems: 'center',
      gap: 6,
    },
    discoverMemberEm: {
      fontSize: 14,
      fontWeight: '800',
      color: theme.text,
    },
    discoverMetaMuted: {
      fontSize: 12,
      fontWeight: '600',
      color: theme.textMuted,
    },
    infoBtnDiscover: {
      padding: 6,
      marginTop: -4,
      marginRight: -4,
      borderRadius: 8,
    },
    buttonDiscoverFull: {
      width: '100%',
      alignSelf: 'stretch',
      backgroundColor: theme.accent,
      borderRadius: 12,
      paddingVertical: 12,
      alignItems: 'center',
      justifyContent: 'center',
    },
    accentRail: {
      position: 'absolute',
      left: 0,
      top: 0,
      bottom: 0,
      width: 4,
      backgroundColor: theme.accent,
      zIndex: 3,
    },
    hero: {
      flex: 2,
      minHeight: 72,
      backgroundColor: heroBg,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: theme.borderSubtle,
    },
    heroDeco: {
      ...StyleSheet.absoluteFillObject,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: 12,
      paddingVertical: 10,
      opacity: decoOpacity,
    },
    liveChatColumn: {
      gap: 5,
      width: '46%',
    },
    liveChatColumnMirror: {
      transform: [{ scaleX: -1 }],
    },
    chatLine: {
      height: 5,
      borderRadius: 999,
      backgroundColor: lineMuted,
    },
    chatLineWide: { width: '100%' },
    chatLineMid: { width: '76%' },
    chatLineShort: { width: '56%' },
    body: {
      flex: 3,
      justifyContent: 'space-between',
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 12,
      backgroundColor: theme.elevated,
    },
    identityRow: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      gap: 12,
      marginBottom: 4,
    },
    avatar: {
      width: 52,
      height: 52,
      borderRadius: 14,
      borderWidth: 1,
      backgroundColor: theme.avatarFallbackBg,
    },
    textCol: { flex: 1, minWidth: 0 },
    title: {
      color: theme.text,
      fontSize: 17,
      fontWeight: '800',
      letterSpacing: -0.35,
      lineHeight: 22,
    },
    subtitle: {
      color: theme.textSecondary,
      fontSize: 12,
      fontWeight: '600',
      marginTop: 4,
      lineHeight: 16,
    },
    bottomRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: 10,
      marginTop: 6,
    },
    meta: {
      flex: 1,
      minWidth: 0,
      color: theme.textMuted,
      fontWeight: '600',
      fontSize: 11,
      letterSpacing: 0.02,
    },
    button: {
      flexShrink: 0,
      backgroundColor: theme.accent,
      borderRadius: 10,
      paddingHorizontal: 14,
      paddingVertical: 9,
      alignItems: 'center',
      justifyContent: 'center',
    },
    buttonPressed: {
      opacity: 0.88,
    },
    buttonDisabled: {
      opacity: 0.72,
    },
    buttonInner: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
    },
    buttonText: {
      color: theme.accentFg,
      fontWeight: '700',
      fontSize: 13,
      letterSpacing: 0.15,
    },
    infoFab: {
      position: 'absolute',
      top: 8,
      right: 8,
      zIndex: 4,
      width: 36,
      height: 36,
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: light ? 'rgba(255,255,255,0.94)' : 'rgba(15, 23, 42, 0.55)',
      borderWidth: 1,
      borderColor: theme.border,
    },
    infoFabPressed: {
      opacity: 0.85,
    },
  });
}

export default function CircleCard({
  item,
  joining,
  onOpen,
  onInfoPress,
  showLiveDiscoverStats = false,
}: Props) {
  const { theme } = useShellTheme();
  const styles = useMemo(() => themedStyles(theme), [theme]);
  const light = theme.mode === 'light';
  const live = useCircleLiveSnapshot(item.circleId);

  const memberDisplay =
    showLiveDiscoverStats && typeof live?.memberCount === 'number'
      ? live.memberCount
      : item.memberCount;
  const watchers =
    showLiveDiscoverStats && typeof live?.previewViewers === 'number' ? live.previewViewers : 0;

  const verified = isCircleVerified({ isVerified: item.isVerified });
  const subtitle = item.rulesText?.trim() || `#${item.slug} · community`;
  const ctaLabel = joining ? 'Joining…' : item.isMember ? 'Open' : 'Join & open';
  const a11yLabel = `${item.title}. ${formatCount(memberDisplay)} members. ${formatLastActivity(
    item.lastActivityAt ?? 0
  )}. ${item.isMember ? 'Open circle' : 'Join and open'}.`;

  const infoIconColor = light ? theme.icon : 'rgba(248,250,252,0.95)';

  const avatarUri = resolveCircleAvatarUrl({
    iconUrl: item.iconUrl,
    bannerUrl: item.bannerUrl,
    title: item.title,
    slug: item.slug,
    rulesText: item.rulesText,
  });

  if (showLiveDiscoverStats) {
    return (
      <View style={styles.cardDiscover}>
        <View style={styles.discoverInner}>
          <View style={styles.discoverTop}>
            <Image
              source={{ uri: avatarUri }}
              style={[styles.discoverAvatar, { borderColor: theme.border }]}
              contentFit="cover"
            />
            <View style={styles.discoverTextCol}>
              <View style={styles.discoverTitleRow}>
                <Text style={styles.discoverTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                {verified ? <CircleVerifiedBadge size={17} /> : null}
              </View>
              <Text style={styles.discoverSubtitle} numberOfLines={1}>
                {subtitle}
              </Text>
            </View>
            {onInfoPress ? (
              <Pressable
                style={({ pressed }) => [styles.infoBtnDiscover, pressed && { opacity: 0.65 }]}
                onPress={onInfoPress}
                hitSlop={10}
                accessibilityRole="button"
                accessibilityLabel={`About ${item.title}`}
              >
                <Info size={20} color={infoIconColor} strokeWidth={2.2} />
              </Pressable>
            ) : (
              <View style={{ width: 28 }} />
            )}
          </View>

          <View style={styles.discoverMetaRow}>
            <Text style={styles.discoverMemberEm}>{formatCount(memberDisplay)} members</Text>
            <Text style={styles.discoverMetaMuted}>·</Text>
            <Text style={styles.discoverMetaMuted}>{formatLastActivity(item.lastActivityAt ?? 0)}</Text>
            {watchers > 0 ? (
              <>
                <Text style={styles.discoverMetaMuted}>·</Text>
                <Text style={styles.discoverMetaMuted}>{formatCount(watchers)} viewing now</Text>
              </>
            ) : null}
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.buttonDiscoverFull,
              pressed && styles.buttonPressed,
              joining && styles.buttonDisabled,
            ]}
            onPress={onOpen}
            disabled={joining}
            accessibilityRole="button"
            accessibilityLabel={a11yLabel}
            accessibilityState={{ disabled: joining }}
          >
            {joining ? (
              <View style={styles.buttonInner}>
                <ActivityIndicator size="small" color={theme.accentFg} />
                <Text style={styles.buttonText}>{ctaLabel}</Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>{ctaLabel}</Text>
            )}
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <View style={styles.accentRail} />
      <View style={styles.hero}>
        <View style={styles.heroDeco} pointerEvents="none">
          <View style={styles.liveChatColumn}>
            <View style={[styles.chatLine, styles.chatLineWide]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineMid]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineWide]} />
          </View>
          <View style={[styles.liveChatColumn, styles.liveChatColumnMirror]}>
            <View style={[styles.chatLine, styles.chatLineWide]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineMid]} />
            <View style={[styles.chatLine, styles.chatLineShort]} />
            <View style={[styles.chatLine, styles.chatLineWide]} />
          </View>
        </View>
      </View>

      {onInfoPress ? (
        <Pressable
          style={({ pressed }) => [styles.infoFab, pressed && styles.infoFabPressed]}
          onPress={onInfoPress}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={`About ${item.title}`}
        >
          <Info size={18} color={infoIconColor} strokeWidth={2.4} />
        </Pressable>
      ) : null}

      <View style={styles.body}>
        <View style={styles.identityRow}>
          <Image
            source={{ uri: avatarUri }}
            style={[styles.avatar, { borderColor: theme.border }]}
            contentFit="cover"
            accessibilityIgnoresInvertColors
          />
          <View style={styles.textCol}>
            <View style={styles.discoverTitleRow}>
              <Text style={styles.title} numberOfLines={2}>
                {item.title}
              </Text>
              {verified ? <CircleVerifiedBadge size={16} /> : null}
            </View>
            <Text style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </Text>
          </View>
        </View>

        <View style={styles.bottomRow}>
          <Text style={styles.meta} numberOfLines={1}>
            {formatCount(memberDisplay)} members · {formatLastActivity(item.lastActivityAt ?? 0)}
          </Text>
          <Pressable
            style={({ pressed }) => [
              styles.button,
              pressed && styles.buttonPressed,
              joining && styles.buttonDisabled,
            ]}
            onPress={onOpen}
            disabled={joining}
            accessibilityRole="button"
            accessibilityLabel={a11yLabel}
            accessibilityState={{ disabled: joining }}
          >
            {joining ? (
              <View style={styles.buttonInner}>
                <ActivityIndicator size="small" color={theme.accentFg} />
                <Text style={styles.buttonText}>{ctaLabel}</Text>
              </View>
            ) : (
              <Text style={styles.buttonText}>{ctaLabel}</Text>
            )}
          </Pressable>
        </View>
      </View>
    </View>
  );
}
