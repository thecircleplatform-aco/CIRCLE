import React, { forwardRef, useMemo } from 'react';
import { Platform, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { CHAT_BUBBLE } from '@/lib/chatBubbleTheme';
import { chatBubbleSurfaceExtras } from '@/lib/chatBubbleChrome';

import type { BubbleSide } from '../popover/messagePopoverLayout';

export type ChatBubbleWithTailProps = {
  side: BubbleSide;
  backgroundColor: string;
  borderColor?: string;
  darkMode?: boolean;
  maxWidth?: number;
  cornerRadii?: ViewStyle;
  showTail?: boolean;
  flush?: boolean;
  sticker?: boolean;
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
};

function radiiWithTail(side: BubbleSide, radii: ViewStyle, showTail: boolean): ViewStyle {
  if (!showTail) return radii;
  if (side === 'incoming') return { ...radii, borderBottomLeftRadius: 0 };
  return { ...radii, borderBottomRightRadius: 0 };
}

export const ChatBubbleWithTail = forwardRef<View, ChatBubbleWithTailProps>(function ChatBubbleWithTail(
  {
    side,
    backgroundColor,
    borderColor = 'transparent',
    darkMode = false,
    maxWidth,
    cornerRadii,
    showTail = true,
    flush = false,
    sticker = false,
    children,
    style,
  },
  ref
) {
  if (sticker) {
    return (
      <View ref={ref} style={[styles.stickerWrap, maxWidth != null && { maxWidth }, style]}>
        {children}
      </View>
    );
  }

  const incoming = side === 'incoming';
  const showBorder = Boolean(borderColor && borderColor !== 'transparent');
  const baseRadius =
    cornerRadii ??
    ({ borderRadius: CHAT_BUBBLE.radius } as ViewStyle);

  const bodyRadius = useMemo(
    () => radiiWithTail(side, baseRadius, showTail),
    [side, baseRadius, showTail]
  );

  if (flush) {
    return (
      <View
        ref={ref}
        style={[
          styles.wrap,
          incoming ? styles.wrapIncoming : styles.wrapOutgoing,
          maxWidth != null && { maxWidth },
          style,
        ]}
      >
        <View
          style={[styles.body, bodyRadius, { backgroundColor, overflow: 'hidden' as const }]}
        >
          <View style={styles.contentFlush}>{children}</View>
        </View>
      </View>
    );
  }

  return (
    <View
      ref={ref}
      style={[
        styles.wrap,
        incoming ? styles.wrapIncoming : styles.wrapOutgoing,
        maxWidth != null && { maxWidth },
        style,
      ]}
    >
      <View
        style={[
          styles.body,
          bodyRadius,
          {
            backgroundColor,
            borderColor: showBorder ? borderColor : 'transparent',
            borderWidth: showBorder ? StyleSheet.hairlineWidth : 0,
            ...chatBubbleSurfaceExtras({ darkMode, bordered: showBorder }),
          },
        ]}
      >
        <View
          style={[
            styles.content,
            { paddingHorizontal: CHAT_BUBBLE.padH, paddingVertical: CHAT_BUBBLE.padV },
          ]}
        >
          {children}
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    maxWidth: '100%',
    flexShrink: 1,
    flexGrow: 0,
    alignSelf: 'flex-start',
    ...(Platform.OS === 'web'
      ? ({ width: 'max-content' } as ViewStyle)
      : null),
  },
  wrapIncoming: { alignSelf: 'flex-start' },
  wrapOutgoing: { alignSelf: 'flex-end' },
  stickerWrap: {
    alignSelf: 'flex-start',
    backgroundColor: 'transparent',
    flexDirection: 'column',
  },
  body: {
    position: 'relative',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    ...(Platform.OS === 'web'
      ? ({ width: 'max-content' } as ViewStyle)
      : null),
  },
  content: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
  },
  contentFlush: {
    alignSelf: 'stretch',
    minWidth: 0,
    padding: 0,
  },
});
