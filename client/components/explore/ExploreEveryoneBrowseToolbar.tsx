import { ArrowDownAZ, Grid2x2, LayoutList } from 'lucide-react-native';
import React, { useCallback } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import {
  everyoneBrowseLayoutLabelKey,
  everyoneBrowseSortLabelKey,
  nextEveryoneBrowseSort,
  type EveryoneBrowseLayout,
  type EveryoneBrowseSort,
} from './exploreEveryoneBrowse';

const LAYOUT_MODES: EveryoneBrowseLayout[] = ['list', 'grid'];

type Props = {
  sort: EveryoneBrowseSort;
  onSortChange: (next: EveryoneBrowseSort) => void;
  layout: EveryoneBrowseLayout;
  onLayoutChange: (next: EveryoneBrowseLayout) => void;
};

export default function ExploreEveryoneBrowseToolbar({ sort, onSortChange, layout, onLayoutChange }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();

  const cycleSort = useCallback(() => {
    onSortChange(nextEveryoneBrowseSort(sort));
  }, [onSortChange, sort]);

  return (
    <View style={styles.row}>
      <Pressable
        onPress={cycleSort}
        accessibilityRole="button"
        accessibilityLabel={t(everyoneBrowseSortLabelKey(sort))}
        style={({ pressed }) => [
          styles.sortChip,
          {
            borderColor: sort !== 'recommended' ? theme.accent : theme.borderSubtle,
            backgroundColor: sort !== 'recommended' ? theme.accentSoft : theme.surface2,
            opacity: pressed ? 0.85 : 1,
          },
        ]}
      >
        <ArrowDownAZ
          size={13}
          color={sort !== 'recommended' ? theme.accent : theme.textMuted}
          strokeWidth={2.3}
        />
        <Text
          style={[
            styles.sortChipText,
            { color: sort !== 'recommended' ? theme.accent : theme.textSecondary },
          ]}
          numberOfLines={1}
        >
          {t(everyoneBrowseSortLabelKey(sort))}
        </Text>
      </Pressable>

      <View style={[styles.layoutGroup, { borderColor: theme.borderSubtle, backgroundColor: theme.surface2 }]}>
        {LAYOUT_MODES.map((mode) => {
          const active = layout === mode;
          const Icon = mode === 'grid' ? Grid2x2 : LayoutList;
          return (
            <Pressable
              key={mode}
              onPress={() => onLayoutChange(mode)}
              accessibilityRole="button"
              accessibilityLabel={t(everyoneBrowseLayoutLabelKey(mode))}
              style={({ pressed }) => [
                styles.layoutBtn,
                active && {
                  backgroundColor: theme.accentSoft,
                  borderColor: theme.accent,
                },
                pressed && !active && { opacity: 0.75 },
              ]}
            >
              <Icon size={14} color={active ? theme.accent : theme.textMuted} strokeWidth={2.2} />
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    flexShrink: 0,
  },
  sortChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    maxWidth: 88,
  },
  sortChipText: {
    fontSize: 11,
    fontWeight: '700',
  },
  layoutGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: 8,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 2,
    gap: 2,
  },
  layoutBtn: {
    width: 30,
    height: 26,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'transparent',
  },
});
