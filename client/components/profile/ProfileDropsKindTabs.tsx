import { AlignLeft, LayoutGrid } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { youPageBackground } from './youPageColors';

export type ProfileDropsKind = 'media' | 'text';

type Props = {
  active: ProfileDropsKind;
  onChange: (kind: ProfileDropsKind) => void;
};

function labelFor(t: (key: string) => string, key: string, fallback: string): string {
  const v = t(key);
  return v !== key ? v : fallback;
}

export default function ProfileDropsKindTabs({ active, onChange }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const mediaLabel = labelFor(t, 'profile.dropsSectionMedia', 'Photos and videos');
  const textLabel = labelFor(t, 'profile.dropsSectionText', 'Text');

  const activeColor = theme.text;
  const inactiveColor = theme.textMuted;

  const pageBg = youPageBackground(theme.mode);

  return (
    <View style={[styles.bar, { borderBottomColor: theme.border, backgroundColor: pageBg }]}>
      <Pressable
        onPress={() => onChange('media')}
        accessibilityRole="tab"
        accessibilityState={{ selected: active === 'media' }}
        accessibilityLabel={mediaLabel}
        style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
      >
        <LayoutGrid
          size={22}
          color={active === 'media' ? activeColor : inactiveColor}
          strokeWidth={active === 'media' ? 2.2 : 1.75}
        />
      </Pressable>
      <Pressable
        onPress={() => onChange('text')}
        accessibilityRole="tab"
        accessibilityState={{ selected: active === 'text' }}
        accessibilityLabel={textLabel}
        style={({ pressed }) => [styles.tab, pressed && styles.tabPressed]}
      >
        <AlignLeft
          size={22}
          color={active === 'text' ? activeColor : inactiveColor}
          strokeWidth={active === 'text' ? 2.2 : 1.75}
        />
      </Pressable>
      <View
        pointerEvents="none"
        style={[
          styles.indicator,
          { backgroundColor: activeColor },
          active === 'media' ? styles.indicatorLeft : styles.indicatorRight,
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
    width: '50%',
  },
  indicatorLeft: {
    left: 0,
  },
  indicatorRight: {
    right: 0,
  },
});
