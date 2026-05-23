import { Image } from 'expo-image';
import { ChevronRight } from 'lucide-react-native';
import React, { useMemo, type ReactNode } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { countryFlagSourceFromStoredCountry } from '../../lib/countries';
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import { formatAgeGenderChip, resolveDiscoverPersonSubtitle } from '../../lib/discoverUserLangs';
import { avatarStyleForGender } from '../../lib/userGender';

export const DISCOVER_PERSON_ROW_PADDING_H = 16;

const WEB_ROW_RESET = Platform.select({
  web: {
    margin: 0,
    borderTopWidth: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
    outlineStyle: 'none',
    outlineWidth: 0,
    appearance: 'none',
    WebkitAppearance: 'none',
    textAlign: 'left',
    cursor: 'pointer',
    boxSizing: 'border-box',
  } as const,
  default: {},
});

type DiscoverPersonListProps = {
  children: ReactNode;
  /** Break out of parent horizontal padding (Explore scroll). */
  bleed?: boolean;
  /** Must match parent scroll `paddingHorizontal` when `bleed` is true. */
  contentPadH?: number;
  /** Full-bleed on native tab — drop side borders/radius. */
  edgeToEdge?: boolean;
};

/** Single white list surface — rows inside share one background with hairline dividers only. */
export function DiscoverPersonList({
  children,
  bleed = false,
  contentPadH = 18,
  edgeToEdge = false,
}: DiscoverPersonListProps) {
  const { theme } = useShellTheme();
  const bleedPad = Math.max(0, contentPadH);
  return (
    <View
      style={[
        styles.listShell,
        edgeToEdge && styles.listShellEdgeToEdge,
        bleed && [
          styles.listShellBleed,
          {
            marginLeft: -bleedPad,
            marginRight: -bleedPad,
            ...(Platform.OS === 'web'
              ? ({
                  width: `calc(100% + ${bleedPad * 2}px)`,
                  maxWidth: `calc(100% + ${bleedPad * 2}px)`,
                } as const)
              : { alignSelf: 'stretch', width: '100%' }),
          },
        ],
        edgeToEdge
          ? {
              backgroundColor: theme.mode === 'dark' ? theme.surface : '#ffffff',
              borderColor: theme.listRowBorder,
              borderWidth: StyleSheet.hairlineWidth,
            }
          : {
              backgroundColor: theme.surface,
              borderColor: theme.listRowBorder,
              borderWidth: StyleSheet.hairlineWidth,
            },
      ]}
    >
      {children}
    </View>
  );
}

export type DiscoverPersonCardProps = {
  user: DiscoverableDmUser;
  onPress: () => void;
  /** Warm profile API before tap completes (hover / touch-down). */
  onPressIn?: () => void;
  isFollowing?: boolean;
  showLiveRing?: boolean;
  busy?: boolean;
  /** When false, draws a hairline divider under the row (person-to-person break). */
  isLast?: boolean;
};

export default function DiscoverPersonCard({
  user,
  onPress,
  onPressIn,
  isFollowing = false,
  showLiveRing = false,
  busy = false,
  isLast = false,
}: DiscoverPersonCardProps) {
  const { theme } = useShellTheme();
  const { t, lang } = useAppUiLocale();
  const intlLocale = lang === 'zh' ? 'zh-CN' : lang;
  const initials = user.displayName
    .split(/\s+/)
    .map((w) => w[0] || '')
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const fallbackAvatar = avatarStyleForGender(user.gender);
  const ageGender = formatAgeGenderChip(user.age, user.gender);
  const flagSource = countryFlagSourceFromStoredCountry(user.country);
  const subtitle = useMemo(
    () => resolveDiscoverPersonSubtitle(user, t, intlLocale),
    [user, t, intlLocale]
  );
  const circleId = user.circleId?.trim() || '';

  return (
    <Pressable
      onPress={onPress}
      onPressIn={onPressIn}
      disabled={busy}
      style={({ pressed }) => [
        styles.row,
        WEB_ROW_RESET,
        {
          backgroundColor: pressed ? theme.listRowPressed : theme.listRowBg,
          borderBottomColor: theme.listRowBorder,
          borderBottomWidth: isLast ? 0 : StyleSheet.hairlineWidth,
        },
      ]}
    >
      <View
        style={[
          styles.avatarRing,
          { borderColor: showLiveRing ? theme.accent : theme.listAvatarBorder },
        ]}
      >
        {user.avatarUrl ? (
          <Image source={{ uri: user.avatarUrl }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback, { backgroundColor: fallbackAvatar.bg }]}>
            <Text style={[styles.avatarText, { color: fallbackAvatar.fg }]}>
              {fallbackAvatar.glyph || initials || '?'}
            </Text>
          </View>
        )}
        {flagSource ? (
          <View style={[styles.flagBadge, { borderColor: theme.listRowBg, backgroundColor: theme.listRowBg }]}>
            <Image source={flagSource} style={styles.flagImg} contentFit="cover" />
          </View>
        ) : null}
      </View>

      <View style={styles.textCol}>
        <View style={styles.nameRow}>
          <Text style={[styles.name, { color: theme.text }]} numberOfLines={1}>
            {user.displayName}
          </Text>
          {isFollowing ? (
            <Text style={[styles.followingBadge, { color: theme.accent }]} numberOfLines={1}>
              {t('discoverUsers.action.circling')}
            </Text>
          ) : null}
        </View>
        {(circleId || ageGender) ? (
          <View style={styles.metaRow}>
            {circleId ? (
              <Text style={[styles.circleId, { color: theme.textMuted }]} numberOfLines={1}>
                @{circleId}
              </Text>
            ) : null}
            {ageGender ? (
              <Text style={[styles.ageGender, { color: theme.textSecondary }]} numberOfLines={1}>
                {ageGender}
              </Text>
            ) : null}
          </View>
        ) : null}
        {subtitle ? (
          <Text style={[styles.subtitle, { color: theme.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}
      </View>

      {busy ? (
        <ActivityIndicator size="small" color={theme.accent} style={styles.trailingSlot} />
      ) : (
        <View
          style={[
            styles.chevronWell,
            {
              backgroundColor: theme.accentSoft,
              borderColor: theme.accent,
            },
          ]}
        >
          <ChevronRight size={20} color={theme.accent} strokeWidth={2.6} />
        </View>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  listShell: {
    alignSelf: 'stretch',
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    ...(Platform.OS === 'web' ? ({ display: 'flex', flexDirection: 'column' } as const) : {}),
  },
  listShellBleed: {},
  listShellEdgeToEdge: {
    borderRadius: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    width: '100%',
    gap: 12,
    paddingHorizontal: DISCOVER_PERSON_ROW_PADDING_H,
    paddingVertical: 14,
    minWidth: 0,
    ...(Platform.OS === 'web'
      ? ({
          maxWidth: '100%',
          width: '100%',
          boxSizing: 'border-box',
        } as const)
      : {}),
  },
  avatarRing: {
    borderWidth: 1.5,
    padding: 2,
    borderRadius: 28,
    position: 'relative',
    flexShrink: 0,
  },
  avatar: {
    width: 48,
    height: 48,
    borderRadius: 24,
  },
  avatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 15,
    fontWeight: '700',
  },
  flagBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 2,
    overflow: 'hidden',
  },
  flagImg: { width: '100%', height: '100%' },
  textCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
    ...(Platform.OS === 'web' ? ({ display: 'flex', flexDirection: 'column' } as const) : {}),
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minWidth: 0,
  },
  name: {
    flexShrink: 1,
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  followingBadge: {
    flexShrink: 0,
    fontSize: 11,
    fontWeight: '700',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    minWidth: 0,
  },
  circleId: {
    flexShrink: 1,
    fontSize: 12,
    fontWeight: '500',
    opacity: 0.72,
  },
  ageGender: {
    flexShrink: 0,
    fontSize: 12,
    fontWeight: '600',
  },
  subtitle: {
    fontSize: 13,
    fontWeight: '500',
    lineHeight: 18,
  },
  trailingSlot: {
    flexShrink: 0,
  },
  chevronWell: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: StyleSheet.hairlineWidth,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...Platform.select({
      web: { boxShadow: '0 2px 8px rgba(34, 158, 217, 0.2)' },
      default: {},
    }),
  },
});
