import React, { createContext, useCallback, useMemo, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';

import { BubbleReactAdder } from './BubbleReactAdder';
import type { BubbleSide } from '../popover/messagePopoverLayout';

type BubbleInteractionContextValue = {
  suppressHoverRail: boolean;
  setSuppressHoverRail: (value: boolean) => void;
  notifyBubbleGestureStart: () => void;
};

/** Lets swipe-to-reply suppress the desktop hover react rail while dragging. */
export const MessageBubbleInteractionContext =
  createContext<BubbleInteractionContextValue | null>(null);

type Props = {
  side: BubbleSide;
  darkMode?: boolean;
  showReact: boolean;
  onReactPress: () => void;
  /** Called when the user starts dragging the bubble (e.g. dismiss open reaction bar). */
  onGestureStart?: () => void;
  children: React.ReactNode;
};

const RAIL_BTN = 22;
const RAIL_GAP = 4;

/** Desktop: compact react control centered on the bubble side, visible on hover only. */
export function MessageBubbleHoverChrome({
  side,
  darkMode = false,
  showReact,
  onReactPress,
  onGestureStart,
  children,
}: Props) {
  const [hovered, setHovered] = useState(false);
  const [suppressHoverRail, setSuppressHoverRail] = useState(false);
  const incoming = side === 'incoming';

  const notifyBubbleGestureStart = useCallback(() => {
    onGestureStart?.();
  }, [onGestureStart]);

  const interactionCtx = useMemo(
    (): BubbleInteractionContextValue => ({
      suppressHoverRail,
      setSuppressHoverRail,
      notifyBubbleGestureStart,
    }),
    [suppressHoverRail, notifyBubbleGestureStart]
  );

  const showRail =
    Platform.OS === 'web' && hovered && showReact && !suppressHoverRail;
  const hoverPad =
    showRail && (incoming ? styles.wrapPadIncoming : styles.wrapPadOutgoing);

  return (
    <MessageBubbleInteractionContext.Provider value={interactionCtx}>
      <View
        style={[styles.wrap, incoming ? styles.wrapIncoming : styles.wrapOutgoing, hoverPad]}
        {...(Platform.OS === 'web'
          ? ({
              onMouseEnter: () => setHovered(true),
              onMouseLeave: () => setHovered(false),
            } as object)
          : {})}
      >
        {children}
        {showRail ? (
          <View
            style={[styles.rail, incoming ? styles.railIncoming : styles.railOutgoing]}
            pointerEvents="box-none"
          >
            <BubbleReactAdder
              side={side}
              darkMode={darkMode}
              variant="icon"
              onPress={onReactPress}
            />
          </View>
        ) : null}
      </View>
    </MessageBubbleInteractionContext.Provider>
  );
}

const pad = RAIL_BTN + RAIL_GAP;

const styles = StyleSheet.create({
  wrap: {
    position: 'relative',
    maxWidth: '100%',
    flexShrink: 1,
  },
  wrapIncoming: {
    alignSelf: 'flex-start',
  },
  wrapOutgoing: {
    alignSelf: 'flex-end',
  },
  wrapPadIncoming: {
    paddingRight: pad,
  },
  wrapPadOutgoing: {
    paddingLeft: pad,
  },
  rail: {
    position: 'absolute',
    top: '50%',
    zIndex: 4,
    justifyContent: 'center',
    marginTop: -(RAIL_BTN / 2),
  },
  railIncoming: {
    right: 0,
  },
  railOutgoing: {
    left: 0,
  },
});
