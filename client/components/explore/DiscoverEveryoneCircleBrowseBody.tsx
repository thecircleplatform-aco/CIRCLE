import React from 'react';
import { Image, Platform, Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { resolveCircleAvatarUrl } from '../../lib/circleAvatarUrl';
import type { DiscoverCircle } from '../../lib/circleSpacesApi';
import { everyoneCardPaletteFor } from './exploreEveryoneCardPalette';
import type { EveryoneBrowseLayout } from './exploreEveryoneBrowse';
import ExploreCircleBrowseList from './ExploreCircleBrowseList';

const GRID_GAP = 10;
const GRID_PAD = 12;
const CELL_WIDTH = '48%' as const;

type CircleActions = {
  onPress: (circle: DiscoverCircle) => void;
};

type Props = {
  circles: DiscoverCircle[];
  layout: EveryoneBrowseLayout;
  bleed?: boolean;
  contentPadH?: number;
  edgeToEdge?: boolean;
  actions: CircleActions;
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

function ColorfulCircleGridCard({
  circle,
  index,
  onPress,
}: {
  circle: DiscoverCircle;
  index: number;
  onPress: () => void;
}) {
  const { theme, mode } = useShellTheme();
  const { t } = useAppUiLocale();
  const palette = everyoneCardPaletteFor(circle.circleId, index, mode);
  const letter = (circle.title || 'C').trim().slice(0, 1).toUpperCase();
  const avatarUri = resolveCircleAvatarUrl({
    iconUrl: circle.iconUrl,
    bannerUrl: circle.bannerUrl,
    title: circle.title,
    slug: circle.slug,
  });
  const memberLine = t('explore.circles.memberCount').replace('{count}', String(circle.memberCount));
  const isHot =
    typeof circle.lastActivityAt === 'number' &&
    circle.lastActivityAt > 0 &&
    Date.now() - circle.lastActivityAt < 3_600_000;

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
      accessibilityLabel={circle.title}
    >
      <View style={[styles.colorStripe, { backgroundColor: palette.header }]} />
      <View style={[styles.colorHero, { backgroundColor: palette.hero }]}>
        <View style={[styles.colorAvatarRing, { borderColor: isHot ? '#22c55e' : palette.ring }]}>
          {avatarUri ? (
            <Image source={{ uri: avatarUri }} style={styles.colorAvatar} />
          ) : (
            <View style={[styles.colorAvatar, styles.colorAvatarFallback, { backgroundColor: theme.accentSoft }]}>
              <Text style={[styles.colorAvatarLetter, { color: theme.accent }]}>{letter}</Text>
            </View>
          )}
        </View>
        {isHot ? (
          <View style={[styles.colorLiveBadge, { borderColor: theme.surface }]}>
            <Text style={styles.colorLiveText}>{t('discoverUsers.badge.onTime')}</Text>
          </View>
        ) : null}
      </View>
      <View style={[styles.colorFooter, { backgroundColor: mode === 'dark' ? 'rgba(15, 23, 42, 0.72)' : '#fff' }]}>
        <Text style={[styles.colorName, { color: theme.text }]} numberOfLines={2}>
          {circle.title}
        </Text>
        <Text style={[styles.colorMeta, { color: palette.meta }]} numberOfLines={1}>
          {memberLine}
        </Text>
        {circle.isMember ? (
          <Text style={[styles.colorJoined, { color: palette.ring }]}>
            {t('explore.circles.joined')}
          </Text>
        ) : null}
      </View>
    </Pressable>
  );
}

export default function DiscoverEveryoneCircleBrowseBody({
  circles,
  layout,
  bleed,
  contentPadH = 0,
  edgeToEdge,
  actions,
}: Props) {
  if (layout === 'list') {
    return (
      <ExploreCircleBrowseList
        circles={circles}
        onPressCircle={actions.onPress}
        bleed={bleed}
        contentPadH={contentPadH}
      />
    );
  }

  return (
    <BrowseGridShell bleed={bleed} contentPadH={contentPadH} edgeToEdge={edgeToEdge}>
      <View style={[styles.grid, { paddingHorizontal: GRID_PAD, gap: GRID_GAP }]}>
        {circles.map((circle, index) => (
          <View key={circle.circleId} style={[styles.gridCell, { width: CELL_WIDTH }]}>
            <ColorfulCircleGridCard
              circle={circle}
              index={index}
              onPress={() => actions.onPress(circle)}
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
  gridCell: { minWidth: 0 },
  colorCard: {
    borderRadius: 14,
    borderWidth: StyleSheet.hairlineWidth,
    overflow: 'hidden',
    minWidth: 0,
  },
  colorStripe: { height: 5, width: '100%' },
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
  colorAvatar: { width: 72, height: 72, borderRadius: 36 },
  colorAvatarFallback: { alignItems: 'center', justifyContent: 'center' },
  colorAvatarLetter: { fontSize: 26, fontWeight: '800' },
  colorLiveBadge: {
    position: 'absolute',
    top: 8,
    right: 8,
    paddingHorizontal: 7,
    paddingVertical: 3,
    borderRadius: 999,
    borderWidth: 1.5,
    backgroundColor: '#22c55e',
  },
  colorLiveText: { color: '#fff', fontSize: 9, fontWeight: '800' },
  colorFooter: { paddingHorizontal: 10, paddingTop: 8, paddingBottom: 10, gap: 4 },
  colorName: { fontSize: 14, fontWeight: '800', letterSpacing: -0.2, lineHeight: 18 },
  colorMeta: { fontSize: 11, fontWeight: '600' },
  colorJoined: { fontSize: 10, fontWeight: '800', marginTop: 2 },
});
