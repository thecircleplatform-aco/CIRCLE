import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';

export type AppScreenHeaderProps = {
  title: React.ReactNode;
  subtitle?: string;
  /** When set, passed to `Text` `numberOfLines` for the subtitle. Omit for no limit (e.g. Rooms explainer). */
  subtitleNumberOfLines?: number;
  /**
   * `segmentTabs`: title left, segment control grows in the middle, optional `segmentTrailing` on the right.
   * `default`: title + optional icon actions on the right.
   */
  layout?: 'default' | 'segmentTabs';
  end?: React.ReactNode;
  /** Inserted after the title row (e.g. extra controls) and before `footer`. */
  afterTitle?: React.ReactNode;
  /** Inserted at the bottom of the padded shell (e.g. search field). */
  footer?: React.ReactNode;
  /** Right column when `layout="segmentTabs"` (balances title left / segment center). */
  segmentTrailing?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

/**
 * Shared top-of-screen chrome: title, optional subtitle, optional end slot, optional footer.
 * Used by tab screens and composed by `SearchHeader` so Chats/Explore stay visually aligned.
 */
export function AppScreenHeader({
  title,
  subtitle,
  subtitleNumberOfLines,
  layout = 'default',
  end,
  afterTitle,
  footer,
  segmentTrailing,
  style,
}: AppScreenHeaderProps) {
  const { theme } = useShellTheme();
  const segmentTabs = layout === 'segmentTabs';
  const hasEnd = Boolean(end);

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }, style]}>
      <View style={[styles.topRow, segmentTabs && hasEnd ? styles.topRowSegment : null]}>
        {segmentTabs && hasEnd ? (
          <>
            <View style={styles.segmentLeading}>
              <Text
                style={[styles.title, { color: theme.text }]}
                numberOfLines={1}
                ellipsizeMode="tail"
              >
                {title}
              </Text>
              {subtitle ? (
                <Text
                  style={[styles.subtitle, { color: theme.textMuted }]}
                  {...(subtitleNumberOfLines !== undefined ? { numberOfLines: subtitleNumberOfLines } : {})}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
            <View style={styles.segmentCenterSlot}>{end}</View>
            <View style={styles.segmentTrailing}>{segmentTrailing}</View>
          </>
        ) : (
          <>
            <View style={styles.titleBlock}>
              <Text style={[styles.title, { color: theme.text }]}>{title}</Text>
              {subtitle ? (
                <Text
                  style={[styles.subtitle, { color: theme.textMuted }]}
                  {...(subtitleNumberOfLines !== undefined ? { numberOfLines: subtitleNumberOfLines } : {})}
                >
                  {subtitle}
                </Text>
              ) : null}
            </View>
            {hasEnd ? <View style={styles.topActions}>{end}</View> : null}
          </>
        )}
      </View>
      {afterTitle ? <View style={styles.afterTitle}>{afterTitle}</View> : null}
      {footer}
    </View>
  );
}

/** Layout tokens shared with `SearchHeader` for the search row. */
export const appScreenHeaderChrome = {
  wrapPaddingH: 16,
  wrapPaddingTop: 8,
  wrapPaddingBottom: 10,
} as const;

const styles = StyleSheet.create({
  wrap: {
    paddingHorizontal: appScreenHeaderChrome.wrapPaddingH,
    paddingTop: appScreenHeaderChrome.wrapPaddingTop,
    paddingBottom: appScreenHeaderChrome.wrapPaddingBottom,
  },
  topRow: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between' },
  /** Title + segment fills middle + trailing actions (segment stretches between columns). */
  topRowSegment: { alignItems: 'center', justifyContent: 'space-between' },
  topActions: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 8,
  },
  titleBlock: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    paddingRight: 6,
  },
  segmentLeading: {
    flexGrow: 0,
    flexShrink: 1,
    minWidth: 0,
    maxWidth: '42%',
    paddingRight: 6,
    alignItems: 'flex-start',
    alignSelf: 'center',
  },
  segmentCenterSlot: {
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 72,
    paddingHorizontal: 4,
    justifyContent: 'center',
    alignItems: 'stretch',
    alignSelf: 'stretch',
  },
  segmentTrailing: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 0,
    paddingLeft: 6,
    alignItems: 'flex-end',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: { fontSize: 29, fontWeight: '800', letterSpacing: -0.4 },
  subtitle: {
    marginTop: 4,
    fontSize: 14,
    fontWeight: '500',
    lineHeight: 20,
  },
  afterTitle: { marginTop: 8 },
});
