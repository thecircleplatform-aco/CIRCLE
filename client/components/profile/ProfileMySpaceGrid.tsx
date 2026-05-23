import { Activity, Image as ImageIcon, StickyNote, Users } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { youHomeCardElevation, youHomeCardSurface } from '../../lib/youHomeNeumorphic';
import YouHomeSectionTitle from './YouHomeSectionTitle';
import { useYouHomeTileWidth } from './youHomeGrid';

export type MySpaceTileId = 'drops' | 'notes' | 'circles' | 'activity';

type Tile = {
  id: MySpaceTileId;
  label: string;
  sub: string;
  icon: React.ReactNode;
  well: string;
};

type Props = {
  onPressTile: (id: MySpaceTileId) => void;
  dropsCount?: number;
  notesCount?: number;
  circlingCount?: number;
};

export default function ProfileMySpaceGrid({
  onPressTile,
  dropsCount = 0,
  notesCount = 0,
  circlingCount = 0,
}: Props) {
  const { theme, mode } = useShellTheme();
  const { t } = useAppUiLocale();
  const dark = mode === 'dark';
  const { tileW, gap } = useYouHomeTileWidth();

  const tiles: Tile[] = [
    {
      id: 'drops',
      label: t('nav.drops'),
      sub: `${dropsCount} saved`,
      icon: <ImageIcon size={18} color={dark ? '#c4b5fd' : '#7c3aed'} strokeWidth={2.1} />,
      well: dark ? 'rgba(124, 58, 237, 0.22)' : 'rgba(124, 58, 237, 0.12)',
    },
    {
      id: 'notes',
      label: 'Notes',
      sub: `${notesCount} notes`,
      icon: <StickyNote size={18} color={dark ? '#fcd34d' : '#ca8a04'} strokeWidth={2.1} />,
      well: dark ? 'rgba(234, 179, 8, 0.2)' : 'rgba(234, 179, 8, 0.12)',
    },
    {
      id: 'circles',
      label: 'Circles',
      sub: `${circlingCount} people`,
      icon: <Users size={18} color={dark ? '#67e8f9' : '#0891b2'} strokeWidth={2.1} />,
      well: dark ? 'rgba(14, 116, 144, 0.24)' : 'rgba(8, 145, 178, 0.12)',
    },
    {
      id: 'activity',
      label: t('profile.section.activity'),
      sub: 'Live now',
      icon: <Activity size={18} color={dark ? '#f9a8d4' : '#db2777'} strokeWidth={2.1} />,
      well: dark ? 'rgba(219, 39, 119, 0.2)' : 'rgba(219, 39, 119, 0.1)',
    },
  ];

  return (
    <View style={styles.wrap}>
      <YouHomeSectionTitle title="My space" first />
      <View style={[styles.grid, { gap }]}>
        {tiles.map((tile) => (
          <Pressable
            key={tile.id}
            accessibilityRole="button"
            accessibilityLabel={tile.label}
            onPress={() => onPressTile(tile.id)}
            style={({ pressed }) => [
              styles.tile,
              {
                width: tileW,
                maxWidth: tileW,
              },
              youHomeCardSurface(theme),
              ...youHomeCardElevation(theme),
              pressed && { opacity: 0.92 },
            ]}
          >
            <View style={[styles.iconWell, { backgroundColor: tile.well }]}>{tile.icon}</View>
            <Text style={[styles.tileTitle, { color: theme.text }]} numberOfLines={1}>
              {tile.label}
            </Text>
            <Text style={[styles.tileSub, { color: theme.textMuted }]} numberOfLines={1}>
              {tile.sub}
            </Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {},
  grid: {
    flexDirection: 'row',
    flexWrap: 'nowrap',
    justifyContent: 'space-between',
  },
  tile: {
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
    paddingVertical: 10,
    paddingHorizontal: 4,
    minHeight: 88,
    alignItems: 'center',
    gap: 4,
  },
  iconWell: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tileTitle: {
    fontSize: 12,
    fontWeight: '800',
    textAlign: 'center',
  },
  tileSub: {
    fontSize: 9,
    fontWeight: '600',
    textAlign: 'center',
    lineHeight: 12,
  },
});
