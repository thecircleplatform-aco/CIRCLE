import { Armchair, ArrowUpFromLine, SquarePlus, Video } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { youHomeCardElevation, youHomeCardSurface } from '../../lib/youHomeNeumorphic';
import YouHomeSectionTitle from './YouHomeSectionTitle';
import { useYouHomeTileWidth } from './youHomeGrid';

export type QuickActionId = 'addNote' | 'newDrop' | 'goLive' | 'createRoom';

type Action = {
  id: QuickActionId;
  label: string;
  icon: React.ReactNode;
  border: string;
  well: string;
  disabled?: boolean;
};

type Props = {
  onAction: (id: QuickActionId) => void;
  noteEnabled?: boolean;
};

export default function ProfileQuickActions({ onAction, noteEnabled = true }: Props) {
  const { theme, mode } = useShellTheme();
  const dark = mode === 'dark';
  const { tileW, gap } = useYouHomeTileWidth();

  const actions: Action[] = [
    {
      id: 'addNote',
      label: 'Add note',
      disabled: !noteEnabled,
      icon: <SquarePlus size={20} color={dark ? '#38bdf8' : '#0284c7'} strokeWidth={2} />,
      border: dark ? 'rgba(56, 189, 248, 0.42)' : 'rgba(2, 132, 199, 0.35)',
      well: dark ? 'rgba(56, 189, 248, 0.12)' : 'rgba(2, 132, 199, 0.08)',
    },
    {
      id: 'newDrop',
      label: 'New drop',
      icon: <ArrowUpFromLine size={20} color={dark ? '#7dd3fc' : '#0ea5e9'} strokeWidth={2} />,
      border: dark ? 'rgba(125, 211, 252, 0.38)' : 'rgba(14, 165, 233, 0.35)',
      well: dark ? 'rgba(14, 165, 233, 0.12)' : 'rgba(14, 165, 233, 0.08)',
    },
    {
      id: 'goLive',
      label: 'Go live',
      icon: <Video size={20} color={dark ? '#f87171' : '#dc2626'} strokeWidth={2} />,
      border: dark ? 'rgba(248, 113, 113, 0.42)' : 'rgba(220, 38, 38, 0.35)',
      well: dark ? 'rgba(239, 68, 68, 0.12)' : 'rgba(239, 68, 68, 0.08)',
    },
    {
      id: 'createRoom',
      label: 'Create room',
      icon: <Armchair size={20} color={dark ? '#c4b5fd' : '#7c3aed'} strokeWidth={2} />,
      border: dark ? 'rgba(192, 132, 252, 0.42)' : 'rgba(124, 58, 237, 0.35)',
      well: dark ? 'rgba(124, 58, 237, 0.14)' : 'rgba(124, 58, 237, 0.08)',
    },
  ];

  return (
    <View style={styles.wrap}>
      <YouHomeSectionTitle title="Quick actions" />
      <View style={[styles.grid, { gap }]}>
        {actions.map((action) => (
          <Pressable
            key={action.id}
            accessibilityRole="button"
            accessibilityLabel={action.label}
            disabled={action.disabled}
            onPress={() => onAction(action.id)}
            style={({ pressed }) => [
              styles.tile,
              {
                width: tileW,
                maxWidth: tileW,
              },
              youHomeCardSurface(theme),
              ...youHomeCardElevation(theme),
              { borderColor: action.border },
              action.disabled && { opacity: 0.45 },
              pressed && !action.disabled && { opacity: 0.92 },
            ]}
          >
            <View style={[styles.iconWell, { backgroundColor: action.well }]}>{action.icon}</View>
            <Text style={[styles.label, { color: theme.text }]} numberOfLines={2}>
              {action.label}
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
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 2,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    minHeight: 84,
  },
  iconWell: {
    width: 40,
    height: 40,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontSize: 10,
    fontWeight: '700',
    textAlign: 'center',
    letterSpacing: -0.1,
  },
});
