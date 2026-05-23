import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import { useShellTheme } from '../contexts/ShellThemeContext';
import { BRANDED_HEADER_ROW_GAP, brandedHeaderTitleTextStyle } from './shell/brandedHeaderTokens';

export type AppScreenHeaderProps = {
  title: React.ReactNode;
  /** Rendered before the title (e.g. app mark). Kept outside the title `Text` so non-text nodes are valid. */
  titleLeading?: React.ReactNode;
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
  titleLeading,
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
  const brandedChrome = Boolean(titleLeading);
  const titleTextStyle = brandedChrome
    ? [brandedHeaderTitleTextStyle, styles.titleShrink, { color: theme.text }]
    : [styles.title, styles.titleShrink, { color: theme.text }];

  return (
    <View style={[styles.wrap, { backgroundColor: theme.bg }, style]}>
      <View style={[styles.topRow, segmentTabs && hasEnd ? styles.topRowSegment : null]}>
        {segmentTabs && hasEnd ? (
          <>
            <View style={styles.segmentLeading}>
              <View style={styles.titleWithLeading}>
                {titleLeading ? <View style={styles.titleLeadingSlot}>{titleLeading}</View> : null}
                <Text
                  style={titleTextStyle}
                  numberOfLines={1}
                  ellipsizeMode="tail"
                >
                  {title}
                </Text>
              </View>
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
              <View style={styles.titleWithLeading}>
                {titleLeading ? <View style={styles.titleLeadingSlot}>{titleLeading}</View> : null}
                <Text style={titleTextStyle}>{title}</Text>
              </View>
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
  /** Title, segment control, then trailing actions pushed to the right edge. */
  topRowSegment: {
    width: '100%',
    alignItems: 'center',
    justifyContent: 'flex-start',
  },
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
    flexShrink: 0,
    minWidth: 0,
    paddingRight: 0,
    alignItems: 'flex-start',
    alignSelf: 'center',
  },
  titleWithLeading: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: BRANDED_HEADER_ROW_GAP,
    minWidth: 0,
    maxWidth: '100%',
  },
  titleLeadingSlot: {
    flexShrink: 0,
  },
  titleShrink: {
    flexShrink: 1,
    minWidth: 0,
  },
  segmentCenterSlot: {
    flex: 1,
    flexGrow: 1,
    flexShrink: 1,
    minWidth: 0,
    marginLeft: 8,
    marginRight: 8,
    paddingHorizontal: 0,
    justifyContent: 'center',
    alignItems: 'stretch',
    alignSelf: 'center',
  },
  segmentTrailing: {
    flexGrow: 0,
    flexShrink: 0,
    minWidth: 0,
    marginLeft: 'auto',
    paddingLeft: 8,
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
