import { Image } from 'expo-image';
import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { countryFlagSourceFromStoredCountry } from '../../lib/countries';
import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';
import { formatAgeGenderChip, resolveDiscoverPersonSubtitle } from '../../lib/discoverUserLangs';
import { avatarStyleForGender } from '../../lib/userGender';
import { everyoneCardPaletteFor } from './exploreEveryoneCardPalette';
import type { EveryoneBrowseLayout } from './exploreEveryoneBrowse';
import DiscoverPersonCardSwipeable from './DiscoverPersonCardSwipeable';
import { DiscoverPersonList } from './DiscoverPersonCard';

const GRID_GAP = 10;
const GRID_PAD = 12;
const CELL_WIDTH = '48%' as const;

type PersonActions = {
  onPress: (peerId: string) => void;
  onMessage: (peerId: string) => void;
  isFollowing: (user: DiscoverableDmUser) => boolean;
  openingPeerId: string | null;
};

type Props = {
  users: DiscoverableDmUser[];
  layout: EveryoneBrowseLayout;
  bleed?: boolean;
  contentPadH?: number;
  edgeToEdge?: boolean;
  actions: PersonActions;
};

function BrowseGridShell({
  children,
  bleed,
  contentPadH,
  edgeToEdge,
}: {
  children: React.ReactNode;
  bleed?: boolean;
  contentPadH?: number;
  edgeToEdge?: boolean;
}) {
  const { theme } = useShellTheme();
  const bleedPad = Math.max(0, contentPadH ?? 0);
  return (
    <View
      style={[
        styles.gridShell,
        edgeToEdge && styles.gridShellEdge,
        bleed && bleedPad > 0 && {
          marginLeft: -bleedPad,
          marginRight: -bleedPad,
          ...(Platform.OS === 'web'
            ? ({
                width: `calc(100% + ${bleedPad * 2}px)`,
                maxWidth: `calc(100% + ${bleedPad * 2}px)`,
              } as const)
            : { alignSelf: 'stretch', width: '100%' }),
        },
        {
          backgroundColor: theme.mode === 'dark' ? theme.surface : '#ffffff',
          borderColor: theme.listRowBorder,
        },
      ]}
    >
      {children}
    </View>
  );
}

function ColorfulGridCard({
  user,
  index,
  onPress,
  showLiveRing,
  isFollowing,
}: {
  user: DiscoverableDmUser;
  index: number;
  onPress: () => void;
  showLiveRing: boolean;
  isFollowing: boolean;
}) {
  const { theme, mode } = useShellTheme();
  const { t, lang } = useAppUiLocale();
  const intlLocale = lang === 'zh' ? 'zh-CN' : lang;
  const palette = everyoneCardPaletteFor(user.peerUserId, index, mode);
  const fallback = avatarStyleForGender(user.gender);
  const initials = (user.displayName || '?').slice(0, 1).toUpperCase();
  const flagSource = countryFlagSourceFromStoredCountry(user.country);
  const ageGender = formatAgeGenderChip(user.age, user.gender);
  const circleId = user.circleId?.trim() || '';
  const subtitle = useMemo(
    () => resolveDiscoverPersonSubtitle(user, t, intlLocale),
    [user, t, intlLocale]
  );
  const interests = (user.interests || []).filter(Boolean).slice(0, 2);
  const footerBg = mode === 'dark' ? 'rgba(15, 23, 42, 0.72)' : '#ffffff';

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.colorCard,
        {
          borderColor: palette.border,
          opacity: pressed ? 0.92 : 1,
          ...(Platform.OS === 'web'
            ? ({ boxShadow: `0 6px 18px ${palette.header}22` } as const)
            : {}),
        },
      ]}
      accessibilityRole="button"
      accessibilityLabel={user.displayName}
    >
      <View style={[styles.colorStripe, { backgroundColor: palette.header }]} />

      <View style={[styles.colorHero, { backgroundColor: palette.hero }]}>
        <View style={[styles.colorAvatarRing, { borderColor: showLiveRing ? '#22c55e' : palette.ring }]}>
          {user.avatarUrl ? (
            <Image source={{ uri: user.avatarUrl }} style={styles.colorAvatar} />
          ) : (
            <View style={[styles.colorAvatar, styles.colorAvatarFallback, { backgroundColor: fallback.bg }]}>
              <Text style={[styles.colorAvatarLetter, { color: fallback.fg }]}>
                {fallback.glyph || initials}
              </Text>
            </View>
          )}
          {flagSource ? (
            <View style={[styles.colorFlag, { borderColor: footerBg, backgroundColor: footerBg }]}>
              <Image source={flagSource} style={styles.colorFlagImg} contentFit="cover" />
            </View>
          ) : null}
        </View>
        {showLiveRing ? (
          <View style={[styles.colorLiveBadge, { backgroundColor: '#22c55e', borderColor: footerBg }]}>
            <Text style={styles.colorLiveText}>{t('discoverUsers.badge.onTime')}</Text>
          </View>
        ) : null}
      </View>

      <View style={[styles.colorFooter, { backgroundColor: footerBg }]}>
        <Text style={[styles.colorName, { color: theme.text }]} numberOfLines={2}>
          {user.displayName}
        </Text>

        <View style={styles.colorMetaRow}>
          {circleId ? (
            <Text style={[styles.colorMeta, { color: palette.meta }]} numberOfLines={1}>
              @{circleId}
            </Text>
          ) : null}
          {ageGender ? (
            <View style={[styles.colorAgePill, { backgroundColor: palette.pillBg, borderColor: palette.border }]}>
              <Text style={[styles.colorAgeText, { color: palette.pillText }]}>{ageGender}</Text>
            </View>
          ) : null}
        </View>

        {subtitle ? (
          <Text style={[styles.colorSubtitle, { color: theme.textSecondary }]} numberOfLines={2}>
            {subtitle}
          </Text>
        ) : null}

        {interests.length > 0 ? (
          <View style={styles.colorTags}>
            {interests.map((tag) => (
              <View
                key={`${user.peerUserId}-${tag}`}
                style={[styles.colorTag, { backgroundColor: palette.pillBg, borderColor: palette.border }]}
              >
                <Text style={[styles.colorTagText, { color: palette.pillText }]} numberOfLines={1}>
                  {tag.charAt(0).toUpperCase() + tag.slice(1)}
                </Text>
              </View>
            ))}
          </View>
        ) : null}

        {isFollowing ? (
          <Text style={[styles.colorFollowing, { color: palette.ring }]}>
            {t('discoverUsers.action.circling')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function DiscoverEveryoneBrowseBody({
  users,
  layout,
  bleed,
  contentPadH = 0,
  edgeToEdge,
  actions,
}: Props) {
  if (layout === 'list') {
    return (
      <DiscoverPersonList bleed={bleed} contentPadH={contentPadH} edgeToEdge={edgeToEdge}>
        {users.map((user, index) => (
          <DiscoverPersonCardSwipeable
            key={user.peerUserId}
            user={user}
            isFollowing={actions.isFollowing(user)}
            showLiveRing={Boolean(user.activeToday)}
            busy={actions.openingPeerId === user.peerUserId}
            isLast={index === users.length - 1}
            onPress={() => actions.onPress(user.peerUserId)}
            onMessage={() => actions.onMessage(user.peerUserId)}
          />
        ))}
      </DiscoverPersonList>
    );
  }

  return (
    <BrowseGridShell bleed={bleed} contentPadH={contentPadH} edgeToEdge={edgeToEdge}>
      <View style={[styles.grid, { paddingHorizontal: GRID_PAD, gap: GRID_GAP }]}>
        {users.map((user, index) => (
          <View key={user.peerUserId} style={[styles.gridCell, { width: CELL_WIDTH }]}>
            <ColorfulGridCard
              user={user}
              index={index}
              showLiveRing={Boolean(user.activeToday)}
              isFollowing={actions.isFollowing(user)}
              onPress={() => actions.onPress(user.peerUserId)}
            />
          </View>
        ))}
      </View>
    </BrowseGridShell>
  );
}

const styles = StyleSheet.create({
  gridShell: {
    alignSelf: 'stretch',
    width: '100%',
    overflow: 'hidden',
    borderRadius: 12,
    borderWidth: StyleSheet.hairlineWidth,
  },
  gridShellEdge: {
    borderRadius: 0,
    borderLeftWidth: 0,
    borderRightWidth: 0,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingVertical: GRID_PAD,
    ...(Platform.OS === 'web' ? ({ display: 'flex' } as const) : {}),
  },
  gridCell: {
    minWidth: 0,
    ...(Platform.OS === 'web' ? ({ flexGrow: 0, flexShrink: 0 } as const) : {}),
  },
  colorCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    minWidth: 0,
  },
  colorStripe: {
    height: 5,
    width: '100%',
  },
  colorHero: {
    alignItems: 'center',
    paddingTop: 12,
    paddingBottom: 10,
    paddingHorizontal: 10,
    position: 'relative',
  },
  colorAvatarRing: {
    borderWidth: 2.5,
    padding: 3,
    borderRadius: 40,
  },
  colorAvatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
  },
  colorAvatarFallback: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  colorAvatarLetter: {
    fontSize: 26,
    fontWeight: '800',
  },
  colorFlag: {
    position: 'absolute',
    right: 0,
    bottom: 0,
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    overflow: 'hidden',
  },
  colorFlagImg: { width: '100%', height: '100%' },
  colorLiveBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1.5,
  },
  colorLiveText: {
    color: '#fff',
    fontSize: 9,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
  colorFooter: {
    paddingHorizontal: 10,
    paddingTop: 8,
    paddingBottom: 10,
    gap: 5,
  },
  colorName: {
    fontSize: 14,
    fontWeight: '800',
    letterSpacing: -0.2,
    lineHeight: 18,
  },
  colorMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    minWidth: 0,
  },
  colorMeta: {
    fontSize: 11,
    fontWeight: '600',
    flexShrink: 1,
  },
  colorAgePill: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    flexShrink: 0,
  },
  colorAgeText: {
    fontSize: 10,
    fontWeight: '700',
  },
  colorSubtitle: {
    fontSize: 11,
    fontWeight: '500',
    lineHeight: 15,
  },
  colorTags: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 5,
    marginTop: 2,
  },
  colorTag: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: '100%',
  },
  colorTagText: {
    fontSize: 10,
    fontWeight: '700',
  },
  colorFollowing: {
    fontSize: 10,
    fontWeight: '800',
    marginTop: 2,
  },
});
