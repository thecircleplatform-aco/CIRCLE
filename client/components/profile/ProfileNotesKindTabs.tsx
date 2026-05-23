import { Archive, Filter, Pin } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { youPageBackground } from './youPageColors';

export type ProfileNotesFilter = 'all' | 'pinned' | 'archived';

type Props = {
  active: ProfileNotesFilter;
  onChange: (filter: ProfileNotesFilter) => void;
};

function labelFor(t: (key: string) => string, key: string, fallback: string): string {
  const v = t(key);
  return v !== key ? v : fallback;
}

const FILTERS: ProfileNotesFilter[] = ['all', 'pinned', 'archived'];

export default function ProfileNotesKindTabs({ active, onChange }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const allLabel = labelFor(t, 'notes.filter.all', 'All');
  const pinnedLabel = labelFor(t, 'notes.filter.pinned', 'Pinned');
  const archivedLabel = labelFor(t, 'notes.filter.archived', 'Archived');
  const labels: Record<ProfileNotesFilter, string> = {
    all: allLabel,
    pinned: pinnedLabel,
    archived: archivedLabel,
  };

  const activeColor = theme.text;
  const inactiveColor = theme.textMuted;
  const pageBg = youPageBackground(theme.mode);
  const activeIndex = FILTERS.indexOf(active);

  return (
    <View style={[styles.bar, { borderBottomColor: theme.border, backgroundColor: pageBg }]}>
      {FILTERS.map((f) => (
        <Pressable
          key={f}
          onPress={() => onChange(f)}
          accessibilityRole="tab"
          accessibilityState={{ selected: active === f }}
          accessibilityLabel={labels[f]}
          style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
        >
          {f === 'all' ? (
            <Filter
              size={22}
              color={active === f ? activeColor : inactiveColor}
              strokeWidth={active === f ? 2.2 : 1.75}
            />
          ) : f === 'pinned' ? (
            <Pin
              size={22}
              color={active === f ? activeColor : inactiveColor}
              strokeWidth={active === f ? 2.2 : 1.75}
            />
          ) : (
            <Archive
              size={22}
              color={active === f ? activeColor : inactiveColor}
              strokeWidth={active === f ? 2.2 : 1.75}
            />
          )}
        </Pressable>
      ))}
      <View
        pointerEvents="none"
        style={[
          styles.indicator,
          { backgroundColor: activeColor, left: `${(activeIndex / FILTERS.length) * 100}%`, width: `${100 / FILTERS.length}%` },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderBottomWidth: StyleSheet.hairlineWidth,
    position: 'relative',
  },
  tab: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    minHeight: 48,
  },
  tabPressed: {
    opacity: 0.72,
  },
  indicator: {
    position: 'absolute',
    bottom: 0,
    height: 2,
  },
});
