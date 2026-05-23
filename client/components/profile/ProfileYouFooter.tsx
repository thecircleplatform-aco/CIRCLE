import { Activity, Droplet, StickyNote, UserCircle } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAppUiLocale } from '../../contexts/AppUiLocaleContext';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { navSelectionHaptic } from '../../lib/haptics';
import { shellSafeBottomInset } from '../../lib/shellLayout';
import { BlurChrome } from '../ui/BlurChrome';

export type YouProfileSection = 'drops' | 'notes' | 'status' | 'edit';

/** Fixed chrome height (excludes safe-area bottom inset). Icons only. */
export const PROFILE_YOU_FOOTER_HEIGHT = 52;

const ICON_SIZE = 22;

type Props = {
  active: YouProfileSection;
  onChange: (section: YouProfileSection) => void;
};

const TABS: Array<{ key: YouProfileSection; labelKey: string; fallback: string; Icon: typeof Droplet }> = [
  { key: 'drops', labelKey: 'nav.drops', fallback: 'Drops', Icon: Droplet },
  { key: 'notes', labelKey: 'profile.statNotes', fallback: 'Notes', Icon: StickyNote },
  { key: 'status', labelKey: 'profile.status', fallback: 'Status', Icon: Activity },
  { key: 'edit', labelKey: 'profile.editProfile', fallback: 'Edit Profile', Icon: UserCircle },
];

export default function ProfileYouFooter({ active, onChange }: Props) {
  const { theme } = useShellTheme();
  const { t } = useAppUiLocale();
  const insets = useSafeAreaInsets();
  const dark = theme.mode === 'dark';
  const bottomInset = shellSafeBottomInset(insets.bottom);

  return (
    <BlurChrome
      intensity={theme.navBlurIntensity}
      tint={theme.navTint}
      style={[
        styles.wrap,
        {
          paddingBottom: Math.max(6, bottomInset),
          backgroundColor: dark ? 'rgba(30, 41, 59, 0.94)' : 'rgba(255, 255, 255, 0.96)',
          borderTopColor: theme.navBorder,
        },
      ]}
    >
      <View style={styles.inner}>
        {TABS.map(({ key, labelKey, fallback, Icon }) => {
          const isActive = active === key;
          const label = t(labelKey) !== labelKey ? t(labelKey) : fallback;
          return (
            <Pressable
              key={key}
              onPress={() => {
                navSelectionHaptic();
                onChange(key);
              }}
              accessibilityRole="button"
              accessibilityState={{ selected: isActive }}
              accessibilityLabel={label}
              style={styles.item}
            >
              <View style={styles.iconWrap}>
                <Icon
                  size={ICON_SIZE}
                  color={isActive ? theme.accent : theme.navIconMuted}
                  strokeWidth={2.1}
                />
              </View>
            </Pressable>
          );
        })}
      </View>
    </BlurChrome>
  );
}

const styles = StyleSheet.create({
  wrap: {
    borderTopWidth: StyleSheet.hairlineWidth,
    zIndex: 30,
  },
  inner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    minHeight: 44,
    paddingTop: 6,
    paddingHorizontal: 4,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
    paddingVertical: 8,
    minWidth: 0,
  },
  iconWrap: {
    width: 24,
    height: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
