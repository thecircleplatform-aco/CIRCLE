import { Image } from 'expo-image';
import { Info, ShoppingCart } from 'lucide-react-native';
import React, { useMemo } from 'react';
import {
  ActivityIndicator,
  Alert,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  type ViewStyle,
  View,
} from 'react-native';

import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  type MartDeal,
} from '../../lib/circleMartCatalog';
import type { DiscoverCircle } from '../../lib/circleSpacesApi';
import type { ShellTheme } from '../../lib/shellTheme';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';

const DARAZ_DEAL = '#f85606';

type Density = 'comfortable' | 'compact';

type Props =
  | {
      variant: 'deal';
      deal: MartDeal;
      addLabel: string;
      buyLabel: string;
      demoCheckoutHint: string;
      density?: Density;
      compactWidth?: number;
      containerStyle?: ViewStyle;
      onOpenListing?: (listingId: string) => void;
    }
  | {
      variant: 'circle';
      item: DiscoverCircle;
      joining: boolean;
      badgeLabel: string;
      primaryLabel: string;
      onPrimary: () => void;
      onInfo?: () => void;
      density?: Density;
      compactWidth?: number;
      containerStyle?: ViewStyle;
    };

function money(n: number) {
  return `$${n.toFixed(2)}`;
}

function fmtMemberCount(n: number): string {
  if (!Number.isFinite(n) || n < 0) return '0';
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`.replace(/\.0M$/, 'M');
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`.replace(/\.0K$/, 'K');
  return String(Math.round(n));
}

function fmtLastActive(ts: number): string {
  if (!Number.isFinite(ts) || ts <= 0) return 'New circle';
  const delta = Date.now() - ts;
  const minute = 60_000;
  const hour = 60 * minute;
  const day = 24 * hour;
  if (delta < 5 * minute) return 'Active now';
  if (delta < hour) return `${Math.max(1, Math.floor(delta / minute))}m ago`;
  if (delta < day) return `${Math.floor(delta / hour)}h ago`;
  return `${Math.floor(delta / day)}d ago`;
}

function tileStyles(theme: ShellTheme, mode: 'light' | 'dark', density: Density) {
  const light = mode === 'light';
  const compact = density === 'compact';
  return StyleSheet.create({
    card: {
      width: compact ? undefined : '100%',
      alignSelf: 'stretch',
      borderRadius: compact ? 14 : 16,
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: mode === 'light' ? 'rgba(15, 23, 42, 0.08)' : theme.border,
      backgroundColor: theme.elevated,
      marginBottom: compact ? 0 : 14,
      overflow: 'hidden',
      ...Platform.select({
        web: compact
          ? { boxShadow: '0 6px 18px rgba(15, 23, 42, 0.10)' }
          : { boxShadow: '0 10px 28px rgba(15, 23, 42, 0.12)' },
        default: {},
      }),
    },
    imageWrap: {
      width: '100%',
      aspectRatio: compact ? 1.12 : 1.2,
      backgroundColor: theme.surface2,
      position: 'relative',
    },
    circleMediaWrap: {
      width: '100%',
      aspectRatio: compact ? 1.45 : 1.55,
      backgroundColor: theme.surface2,
      position: 'relative',
    },
    image: { width: '100%', height: '100%' },
    mediaDim: {
      ...StyleSheet.absoluteFillObject,
      backgroundColor: mode === 'light' ? 'rgba(15, 23, 42, 0.12)' : 'rgba(15, 23, 42, 0.3)',
    },
    badgeDeal: {
      position: 'absolute',
      left: compact ? 6 : 10,
      top: compact ? 6 : 10,
      paddingHorizontal: compact ? 6 : 10,
      paddingVertical: compact ? 3 : 5,
      borderRadius: compact ? 3 : 4,
      backgroundColor: DARAZ_DEAL,
    },
    badgeDealText: {
      color: '#fff',
      fontSize: compact ? 10 : 12,
      fontWeight: '900',
      letterSpacing: 0.2,
    },
    badgeSpace: {
      position: 'absolute',
      left: compact ? 6 : 10,
      top: compact ? 6 : 10,
      paddingHorizontal: compact ? 6 : 10,
      paddingVertical: compact ? 3 : 5,
      borderRadius: compact ? 3 : 4,
      backgroundColor: theme.accent,
    },
    badgeSpaceText: { color: theme.accentFg, fontSize: compact ? 9 : 11, fontWeight: '800' },
    infoBtn: {
      position: 'absolute',
      right: compact ? 5 : 8,
      top: compact ? 5 : 8,
      width: compact ? 30 : 36,
      height: compact ? 30 : 36,
      borderRadius: compact ? 8 : 10,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: light ? 'rgba(255,255,255,0.92)' : 'rgba(15, 23, 42, 0.55)',
      borderWidth: 1,
      borderColor: theme.border,
    },
    body: {
      paddingHorizontal: compact ? 12 : 15,
      paddingTop: compact ? 10 : 13,
      paddingBottom: compact ? 12 : 15,
      gap: compact ? 5 : 8,
    },
    circleBody: {
      paddingTop: compact ? 22 : 24,
    },
    avatarRing: {
      position: 'absolute',
      left: compact ? 12 : 14,
      bottom: compact ? -18 : -20,
      width: compact ? 40 : 46,
      height: compact ? 40 : 46,
      borderRadius: 999,
      borderWidth: 2,
      borderColor: theme.elevated,
      overflow: 'hidden',
      backgroundColor: theme.surface2,
    },
    avatarImage: { width: '100%', height: '100%' },
    title: {
      color: theme.text,
      fontSize: compact ? 13 : 16.5,
      fontWeight: '900',
      letterSpacing: -0.25,
      lineHeight: compact ? 18 : 22,
    },
    subMuted: {
      color: theme.textMuted,
      fontSize: compact ? 11 : 12.5,
      fontWeight: '600',
      marginTop: compact ? 0 : 2,
    },
    ratingRow: { flexDirection: 'row', alignItems: 'center', gap: compact ? 4 : 6, flexWrap: 'wrap' },
    ratingStar: { color: '#fbbf24', fontSize: compact ? 11 : 13, fontWeight: '800' },
    ratingText: { color: theme.textSecondary, fontSize: compact ? 10 : 12, fontWeight: '700' },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', gap: compact ? 6 : 10, flexWrap: 'wrap' },
    priceNow: {
      color: DARAZ_DEAL,
      fontSize: compact ? 15 : 22,
      fontWeight: '900',
      letterSpacing: -0.5,
    },
    priceWas: {
      color: theme.textMuted,
      fontSize: compact ? 11 : 14,
      fontWeight: '600',
      textDecorationLine: 'line-through',
    },
    actions: { flexDirection: 'row', alignItems: 'stretch', gap: 10, marginTop: 2 },
    cartBtn: {
      width: compact ? 40 : 48,
      borderRadius: compact ? 8 : 10,
      borderWidth: 1,
      borderColor: theme.border,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.inputBg,
    },
    buyBtn: {
      flex: 1,
      borderRadius: compact ? 8 : 10,
      paddingVertical: compact ? 9 : 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.accent,
    },
    buyBtnText: {
      color: theme.accentFg,
      fontWeight: '900',
      fontSize: compact ? 12.5 : 14.5,
      letterSpacing: 0.2,
    },
    primaryFull: {
      width: '100%',
      borderRadius: compact ? 11 : 13,
      minHeight: compact ? 40 : 44,
      paddingVertical: compact ? 10 : 12,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: theme.accent,
    },
    primaryFullDisabled: { opacity: 0.72 },
  });
}

export default function MartProductTile(props: Props) {
  const { theme } = useShellTheme();
  const density = props.density ?? 'comfortable';
  const styles = useMemo(() => tileStyles(theme, theme.mode, density), [theme, density]);

  if (props.variant === 'deal') {
    const { deal, addLabel, buyLabel, demoCheckoutHint, containerStyle, compactWidth, onOpenListing } = props;
    const priceValue = deal.price ?? 0;
    const showCompare = deal.compareAt != null && deal.compareAt > priceValue;
    const creatorMeta = [deal.builderName, deal.circleTitle].filter(Boolean).join(' · ');
    const compact = density === 'compact';

    const onOpen = () => {
      if (onOpenListing) {
        onOpenListing(deal.id);
        return;
      }
      if (Platform.OS === 'web' && typeof window !== 'undefined') {
        window.alert(demoCheckoutHint);
        return;
      }
      Alert.alert(buyLabel, demoCheckoutHint);
    };

    const cardShell = (inner: React.ReactNode) =>
      compact ? (
        <Pressable
          onPress={onOpen}
          style={({ pressed }) => [
            styles.card,
            compactWidth != null ? { width: compactWidth } : null,
            containerStyle,
            pressed && { opacity: 0.94 },
          ]}
          accessibilityRole="button"
          accessibilityLabel={`${deal.title}. ${buyLabel}`}
        >
          {inner}
        </Pressable>
      ) : (
        <View
          style={[styles.card, containerStyle, compactWidth != null ? { width: compactWidth } : null]}
        >
          {inner}
        </View>
      );

    return cardShell(
      <>
        <View style={styles.imageWrap}>
          <Image source={{ uri: deal.image }} style={styles.image} contentFit="cover" />
          {deal.badge ? (
            <View style={styles.badgeDeal}>
              <Text style={styles.badgeDealText}>{deal.badge}</Text>
            </View>
          ) : null}
        </View>
        <View style={styles.body}>
          <Text style={styles.title} numberOfLines={2}>
            {deal.title}
          </Text>
          {creatorMeta ? (
            <Text style={styles.subMuted} numberOfLines={1}>
              {creatorMeta}
            </Text>
          ) : (
            <View style={styles.ratingRow}>
              <Text style={styles.ratingStar}>★</Text>
              <Text style={styles.ratingText}>
                {(deal.rating ?? 4.5).toFixed(1)} ({(deal.reviewCount ?? 0).toLocaleString()})
              </Text>
            </View>
          )}
          <View style={styles.priceRow}>
            <Text style={styles.priceNow}>
              {priceValue === 0 && deal.compareAt == null ? 'Free' : money(priceValue)}
            </Text>
            {showCompare ? <Text style={styles.priceWas}>{money(deal.compareAt!)}</Text> : null}
          </View>
          {compact ? null : (
            <View style={styles.actions}>
              <Pressable
                style={({ pressed }) => [styles.cartBtn, pressed && { opacity: 0.88 }]}
                onPress={onOpen}
                accessibilityRole="button"
                accessibilityLabel={addLabel}
              >
                <ShoppingCart size={20} color={theme.accent} strokeWidth={2.2} />
              </Pressable>
              <Pressable
                style={({ pressed }) => [styles.buyBtn, pressed && { opacity: 0.92 }]}
                onPress={onOpen}
                accessibilityRole="button"
                accessibilityLabel={buyLabel}
              >
                <Text style={styles.buyBtnText}>{buyLabel}</Text>
              </Pressable>
            </View>
          )}
        </View>
      </>
    );
  }

  const { item, joining, badgeLabel, primaryLabel, onPrimary, onInfo, containerStyle, compactWidth } = props;
  const avatarUri = resolveCircleAvatarUrl({
    iconUrl: item.iconUrl,
    bannerUrl: item.bannerUrl,
    title: item.title,
    slug: item.slug,
    rulesText: item.rulesText,
  });
  const subtitle = item.rulesText?.trim() || `#${item.slug} community`;
  const infoIcon = theme.mode === 'light' ? theme.icon : 'rgba(248,250,252,0.95)';
  const activity = fmtLastActive(Number(item.lastActivityAt || 0));
  const members = `${fmtMemberCount(Number(item.memberCount || 0))} members`;
  const mediaUri = item.bannerUrl?.trim() || avatarUri;

  const circleCompact = density === 'compact';

  return (
    <Pressable
      onPress={onInfo ?? onPrimary}
      style={({ pressed }) => [
        styles.card,
        containerStyle,
        compactWidth != null ? { width: compactWidth } : null,
        pressed && { opacity: 0.98 },
      ]}
      accessibilityRole="button"
      accessibilityLabel={`Open ${item.title} details`}
    >
      <View style={styles.circleMediaWrap}>
        <Image source={{ uri: mediaUri }} style={styles.image} contentFit="cover" />
        <View style={styles.mediaDim} />
        <View style={styles.badgeSpace}>
          <Text style={styles.badgeSpaceText}>{badgeLabel}</Text>
        </View>
        {onInfo ? (
          <Pressable
            style={({ pressed }) => [styles.infoBtn, pressed && { opacity: 0.85 }]}
            onPress={onInfo}
            hitSlop={8}
            accessibilityRole="button"
            accessibilityLabel={`About ${item.title}`}
          >
            <Info size={circleCompact ? 16 : 18} color={infoIcon} strokeWidth={2.4} />
          </Pressable>
        ) : null}
        <View style={styles.avatarRing}>
          <Image source={{ uri: avatarUri }} style={styles.avatarImage} contentFit="cover" />
        </View>
      </View>
      <View style={[styles.body, styles.circleBody]}>
        <Text style={styles.title} numberOfLines={2}>
          {item.title}
        </Text>
        <Text style={styles.subMuted} numberOfLines={2}>
          {subtitle}
        </Text>
        <View style={styles.ratingRow}>
          <Text style={styles.ratingText}>{members}</Text>
          <Text style={styles.ratingText}>•</Text>
          <Text style={styles.ratingText}>{activity}</Text>
        </View>
        <Pressable
          style={({ pressed }) => [
            styles.primaryFull,
            pressed && { opacity: 0.92 },
            joining && styles.primaryFullDisabled,
          ]}
          onPress={(e) => {
            e.stopPropagation();
            onPrimary();
          }}
          disabled={joining}
          accessibilityRole="button"
          accessibilityLabel={primaryLabel}
        >
          {joining ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <ActivityIndicator size="small" color={theme.accentFg} />
              <Text style={styles.buyBtnText}>{primaryLabel}</Text>
            </View>
          ) : (
            <Text style={styles.buyBtnText}>{primaryLabel}</Text>
          )}
        </Pressable>
      </View>
    </Pressable>
  );
}
