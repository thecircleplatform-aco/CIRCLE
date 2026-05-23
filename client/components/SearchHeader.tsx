import React from 'react';
import { Alert, Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Plus, Search, type LucideIcon } from 'lucide-react-native';
import { AppScreenHeader } from './AppScreenHeader';
import { BrandedHeaderMark } from './shell';
import { useShellTheme } from '../contexts/ShellThemeContext';

type Props = {
  title: React.ReactNode;
  /** Show the Circle mark before the title (aligned with Explore tab chrome). */
  brandMark?: boolean;
  /** One line under the title (e.g. value prop). */
  subtitle?: string;
  /** Rendered after the title row and before the search field. */
  betweenTitleAndSearch?: React.ReactNode;
  /** When set, shown at the end of the title row instead of right/camera actions (e.g. segment tabs). */
  topRowEnd?: React.ReactNode;
  /** Right side of the title row when `topRowEnd` is set (segment header layout). */
  topRowTrailing?: React.ReactNode;
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  /** Use Circle accent for search field + header icon wells (Chats). */
  brandChrome?: boolean;
  /** Default true for Chats parity; set false if not needed. */
  showCamera?: boolean;
  onCameraPress?: () => void;
  rightActionIcon?: LucideIcon;
  rightActionLabel?: string;
  onRightActionPress?: () => void;
  /** Second icon in the title row (e.g. New chat next to Find). */
  rightAction2Icon?: LucideIcon;
  rightAction2Label?: string;
  onRightAction2Press?: () => void;
  /** Icons inside the search row (e.g. filter, AI match). */
  searchTrailing?: React.ReactNode;
};

export function SearchHeader({
  title,
  brandMark = false,
  subtitle,
  betweenTitleAndSearch,
  topRowEnd,
  topRowTrailing,
  value,
  onChange,
  placeholder = 'Search',
  brandChrome = false,
  showCamera = true,
  rightActionIcon: RightActionIcon,
  rightActionLabel = 'Action',
  onRightActionPress,
  rightAction2Icon: RightAction2Icon,
  rightAction2Label = 'Action',
  onRightAction2Press,
  searchTrailing,
}: Props) {
  const { theme } = useShellTheme();
  const isDark = theme.mode === 'dark';
  const brandWellBg = isDark ? 'rgba(34, 158, 217, 0.22)' : 'rgba(34, 158, 217, 0.14)';
  const brandWellBorder = isDark ? 'rgba(34, 158, 217, 0.45)' : 'rgba(34, 158, 217, 0.32)';
  const brandSearchBg = isDark ? 'rgba(34, 158, 217, 0.1)' : 'rgba(34, 158, 217, 0.07)';
  const brandSearchBorder = isDark ? 'rgba(34, 158, 217, 0.32)' : 'rgba(34, 158, 217, 0.2)';

  const iconBtnSurface = brandChrome
    ? { backgroundColor: brandWellBg, borderColor: brandWellBorder, borderWidth: StyleSheet.hairlineWidth }
    : { backgroundColor: theme.inputBg, borderWidth: 0 };
  const iconTint = brandChrome ? theme.accent : theme.icon;
  const searchSurface = brandChrome
    ? { backgroundColor: brandSearchBg, borderColor: brandSearchBorder }
    : { backgroundColor: theme.inputBg, borderColor: theme.inputBorder };
  const searchIconTint = brandChrome ? theme.accent : theme.placeholder;

  const showComingSoon = () => {
    Alert.alert('Coming soon');
  };

  const endIcons = topRowEnd ? null : (
    <>
      {RightActionIcon ? (
        <Pressable
          onPress={onRightActionPress}
          style={[styles.iconBtn, iconBtnSurface]}
          accessibilityRole="button"
          accessibilityLabel={rightActionLabel}
        >
          <RightActionIcon size={20} color={iconTint} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      {RightAction2Icon && onRightAction2Press ? (
        <Pressable
          onPress={onRightAction2Press}
          style={[styles.iconBtn, iconBtnSurface]}
          accessibilityRole="button"
          accessibilityLabel={rightAction2Label}
        >
          <RightAction2Icon size={20} color={iconTint} strokeWidth={2.2} />
        </Pressable>
      ) : null}
      {showCamera ? (
        <Pressable
          onPress={showComingSoon}
          style={[styles.iconBtn, styles.circularIconBtn, iconBtnSurface]}
          accessibilityRole="button"
          accessibilityLabel="Add"
        >
          <Plus size={20} color={iconTint} strokeWidth={2.2} />
        </Pressable>
      ) : null}
    </>
  );

  const titleLeading = brandMark ? <BrandedHeaderMark /> : undefined;

  return (
    <AppScreenHeader
      title={title}
      titleLeading={titleLeading}
      subtitle={subtitle}
      subtitleNumberOfLines={subtitle ? 2 : undefined}
      layout={topRowEnd ? 'segmentTabs' : 'default'}
      end={topRowEnd ?? endIcons}
      segmentTrailing={topRowTrailing}
      afterTitle={betweenTitleAndSearch}
      footer={
        <View style={[styles.search, searchSurface]}>
          <Search size={16} color={searchIconTint} strokeWidth={2.2} />
          <TextInput
            value={value}
            onChangeText={onChange}
            placeholder={placeholder}
            placeholderTextColor={theme.placeholder}
            style={[styles.input, styles.inputWebNoFocusRing, { color: theme.text }]}
          />
          {searchTrailing ? <View style={styles.searchTrailing}>{searchTrailing}</View> : null}
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  iconBtn: {
    width: 34,
    height: 34,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circularIconBtn: {
    borderRadius: 10,
  },
  search: {
    marginTop: 10,
    minHeight: 40,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
    borderWidth: StyleSheet.hairlineWidth,
  },
  input: { flex: 1, fontSize: 14, fontWeight: '500', paddingVertical: 0, minWidth: 0 },
  searchTrailing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  /** Web browsers draw a default focus outline; keep focus styling on the outer search pill only. */
  inputWebNoFocusRing: Platform.select({
    web: {
      borderWidth: 0,
      outlineWidth: 0,
      outlineColor: 'transparent',
      boxShadow: 'none',
    },
    default: {},
  }),
});
