import { Platform, type ViewStyle } from 'react-native';

/** Kills accidental halo / drop-shadow on RN-web chat bubbles. */
export const CHAT_BUBBLE_WEB_FLAT: ViewStyle =
  Platform.OS === 'web'
    ? ({
        boxShadow: 'none',
        filter: 'none',
        WebkitBoxShadow: 'none',
        WebkitFilter: 'none',
        outlineStyle: 'none',
        outlineWidth: 0,
        backgroundClip: 'padding-box',
      } as ViewStyle)
    : {};

export const CHAT_BUBBLE_WEB_OVERFLOW: 'visible' | 'hidden' =
  Platform.OS === 'web' ? 'visible' : 'hidden';
