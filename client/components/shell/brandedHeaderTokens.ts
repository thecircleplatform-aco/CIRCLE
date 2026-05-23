import type { TextStyle } from 'react-native';

/** Circle mark beside shell page titles (Explore, Chats, Drops, Rooms, …). */
export const BRANDED_HEADER_LOGO_SIZE = 28;

export const BRANDED_HEADER_ROW_GAP = 8;

export const BRANDED_HEADER_ROW_MIN_HEIGHT = 36;

/** Title text next to the mark — keep in sync with `BrandedTopBar` and `AppScreenHeader` (when `titleLeading` is set). */
export const brandedHeaderTitleTextStyle: TextStyle = {
  fontSize: 22,
  fontWeight: '800',
  letterSpacing: -0.45,
};
