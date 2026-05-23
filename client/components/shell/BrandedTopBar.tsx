import React from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import CircleLogo from '../CircleLogo';
import { useShellTheme } from '../../contexts/ShellThemeContext';
import { BrandedHeaderMark } from './BrandedHeaderMark';
import {
  BRANDED_HEADER_LOGO_SIZE,
  BRANDED_HEADER_ROW_GAP,
  BRANDED_HEADER_ROW_MIN_HEIGHT,
  brandedHeaderTitleTextStyle,
} from './brandedHeaderTokens';

export type BrandedTopBarProps = {
  title: React.ReactNode;
  /** Grows to fill space (e.g. segment switcher). */
  end?: React.ReactNode;
  /** Fixed column after `end` (e.g. icon buttons). */
  trailing?: React.ReactNode;
  logoSize?: number;
  stroke?: string;
  style?: StyleProp<ViewStyle>;
  testID?: string;
};

/**
 * Logo + page title + optional flexible `end` and fixed `trailing`.
 * Sticky padding / blur live at the screen level, not here.
 */
export function BrandedTopBar({
  title,
  end,
  trailing,
  logoSize = BRANDED_HEADER_LOGO_SIZE,
  stroke: strokeProp,
  style,
  testID,
}: BrandedTopBarProps) {
  const { theme } = useShellTheme();
  const stroke = strokeProp ?? theme.accent;

  const mark =
    logoSize === BRANDED_HEADER_LOGO_SIZE ? (
      <BrandedHeaderMark stroke={strokeProp} />
    ) : (
      <CircleLogo size={logoSize} stroke={stroke} />
    );

  return (
    <View style={[styles.row, style]} testID={testID}>
      <View style={styles.brandGroup}>
        {mark}
        {typeof title === 'string' || typeof title === 'number' ? (
          <Text
            style={[brandedHeaderTitleTextStyle, styles.titleShrinkNone, { color: theme.text }]}
            numberOfLines={1}
          >
            {title}
          </Text>
        ) : (
          title
        )}
      </View>
      {end ? <View style={styles.endSlot}>{end}</View> : null}
      {trailing ? <View style={styles.trailingSlot}>{trailing}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: BRANDED_HEADER_ROW_GAP,
    minHeight: BRANDED_HEADER_ROW_MIN_HEIGHT,
    width: '100%',
    alignSelf: 'stretch',
  },
  brandGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: BRANDED_HEADER_ROW_GAP,
    flexShrink: 0,
  },
  titleShrinkNone: {
    flexShrink: 0,
  },
  endSlot: {
    flex: 1,
    minWidth: 0,
    alignSelf: 'stretch',
  },
  trailingSlot: {
    flexShrink: 0,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
});
