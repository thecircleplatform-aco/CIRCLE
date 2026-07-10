import { Reply } from 'lucide-react-native';
import React, { useCallback, useContext, useEffect, useMemo, useRef, type ComponentType } from 'react';
import { Platform, StyleSheet, View, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Extrapolation,
  interpolate,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { premiumSpring } from '../../lib/premium/motionPresets';
import { CHAT_BUBBLE_WEB_FLAT } from '../../lib/chatBubbleWebFlat';
import { replyHapticCommit, replyHapticLight } from '../../lib/haptics';
import { createDoubleTapReplyGesture } from './DoubleTapReplyHandler';
import { MessageBubbleInteractionContext } from '@/src/chat-kit/bubbles/MessageBubbleHoverChrome';

const MAX_DRAG = 96;
const COMMIT_THRESHOLD = 52;
/** Max gap between taps when counting triple on web. */
const WEB_TRIPLE_GAP_MS = 520;

type WebClickViewProps = React.ComponentProps<typeof View> & {
  onClick?: () => void;
  onDoubleClick?: () => void;
};
const WebClickView = View as unknown as ComponentType<WebClickViewProps>;

export type SwipeableMessageBubbleProps = {
  children: React.ReactNode;
  onQuickReply: () => void;
  /** Incoming: drag right. Outgoing: drag left. */
  isOutgoing?: boolean;
  /** When false, only double-tap / double-click applies */
  swipeEnabled?: boolean;
  /** Set false when a child handles double-tap (e.g. image delayed open + reply). */
  doubleTapEnabled?: boolean;
  /** Three quick taps translate (native). Disables double-tap reply on this bubble — use swipe to reply. */
  onTripleTapTranslate?: () => void;
  disabled?: boolean;
};

function triggerReply(onQuickReply: () => void) {
  replyHapticLight();
  onQuickReply();
}

function triggerSwipeReply(onQuickReply: () => void) {
  replyHapticCommit();
  onQuickReply();
}

function triggerTripleTranslate(onTripleTapTranslate: () => void) {
  replyHapticLight();
  onTripleTapTranslate();
}

/** Web: supports both double-tap reply and optional triple-tap translate. */
function WebMultiTapWrap({
  children,
  onQuickReply,
  onTriple,
}: {
  children: React.ReactNode;
  onQuickReply?: () => void;
  onTriple?: () => void;
}) {
  const lastPressAt = useRef(0);
  const countRef = useRef(0);
  const resetTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const delayedDoubleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (resetTimer.current) clearTimeout(resetTimer.current);
      if (delayedDoubleTimer.current) clearTimeout(delayedDoubleTimer.current);
    },
    []
  );

  const onClick = useCallback(() => {
    const now = Date.now();
    if (resetTimer.current) {
      clearTimeout(resetTimer.current);
      resetTimer.current = null;
    }
    if (delayedDoubleTimer.current) {
      clearTimeout(delayedDoubleTimer.current);
      delayedDoubleTimer.current = null;
    }
    if (now - lastPressAt.current > WEB_TRIPLE_GAP_MS) {
      countRef.current = 0;
    }
    countRef.current += 1;
    lastPressAt.current = now;

    if (countRef.current >= 3 && onTriple) {
      countRef.current = 0;
      triggerTripleTranslate(onTriple);
      return;
    }

    resetTimer.current = setTimeout(() => {
      countRef.current = 0;
      resetTimer.current = null;
    }, WEB_TRIPLE_GAP_MS + 40);
  }, [onTriple]);

  const onDoubleClick = useCallback(
    (e?: { preventDefault?: () => void; stopPropagation?: () => void }) => {
      e?.preventDefault?.();
      e?.stopPropagation?.();
      if (!onQuickReply) return;
      countRef.current = 0;
      if (resetTimer.current) {
        clearTimeout(resetTimer.current);
        resetTimer.current = null;
      }
      if (delayedDoubleTimer.current) {
        clearTimeout(delayedDoubleTimer.current);
        delayedDoubleTimer.current = null;
      }
      triggerReply(onQuickReply);
    },
    [onQuickReply]
  );

  const wrapStyle: ViewStyle = {
    ...styles.webPressWrap,
    ...(Platform.OS === 'web' ? ({ cursor: 'default' } as unknown as ViewStyle) : {}),
  };

  return (
    <WebClickView
      onClick={onTriple ? onClick : undefined}
      onDoubleClick={onQuickReply ? onDoubleClick : undefined}
      style={wrapStyle}
    >
      {children}
    </WebClickView>
  );
}

export function SwipeableMessageBubble({
  children,
  onQuickReply,
  isOutgoing = false,
  swipeEnabled = true,
  doubleTapEnabled = true,
  onTripleTapTranslate,
  disabled,
}: SwipeableMessageBubbleProps) {
  const dragX = useSharedValue(0);
  const bubbleInteraction = useContext(MessageBubbleInteractionContext);
  const dragMovedRef = useRef(false);
  const suppressCooldownRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (suppressCooldownRef.current) clearTimeout(suppressCooldownRef.current);
    },
    []
  );

  const setHoverSuppressed = useCallback(
    (value: boolean) => {
      bubbleInteraction?.setSuppressHoverRail(value);
    },
    [bubbleInteraction]
  );

  const clearHoverSuppressSoon = useCallback(() => {
    if (suppressCooldownRef.current) clearTimeout(suppressCooldownRef.current);
    suppressCooldownRef.current = setTimeout(() => {
      bubbleInteraction?.setSuppressHoverRail(false);
      suppressCooldownRef.current = null;
    }, 280);
  }, [bubbleInteraction]);

  const markDragMoved = useCallback(() => {
    dragMovedRef.current = true;
  }, []);

  const onBubbleGestureStart = useCallback(() => {
    bubbleInteraction?.notifyBubbleGestureStart();
    setHoverSuppressed(true);
  }, [bubbleInteraction, setHoverSuppressed]);

  const onBubbleGestureEnd = useCallback(() => {
    if (dragMovedRef.current) {
      clearHoverSuppressSoon();
    } else {
      setHoverSuppressed(false);
    }
    dragMovedRef.current = false;
  }, [clearHoverSuppressSoon, setHoverSuppressed]);

  const panEnabled = swipeEnabled && !disabled;

  const commitSwipe = useCallback(() => {
    triggerSwipeReply(onQuickReply);
  }, [onQuickReply]);

  const pan = useMemo(() => {
    const gesture = Gesture.Pan()
      .enabled(panEnabled)
      .failOffsetY([-22, 22])
      .onBegin(() => {
        'worklet';
        runOnJS(onBubbleGestureStart)();
      })
      .onUpdate((e) => {
        'worklet';
        if (Math.abs(e.translationX) > 8) {
          runOnJS(markDragMoved)();
        }
        if (isOutgoing) {
          const x = Math.min(0, e.translationX);
          dragX.value = Math.max(-MAX_DRAG, x);
        } else {
          const x = Math.max(0, e.translationX);
          dragX.value = Math.min(MAX_DRAG, x);
        }
      })
      .onEnd((e) => {
        'worklet';
        const passed = isOutgoing
          ? e.translationX < -COMMIT_THRESHOLD
          : e.translationX > COMMIT_THRESHOLD;
        if (passed) {
          runOnJS(commitSwipe)();
        }
        dragX.value = withSpring(0, premiumSpring.gesture);
      })
      .onFinalize(() => {
        'worklet';
        runOnJS(onBubbleGestureEnd)();
      });

    if (isOutgoing) {
      return gesture.activeOffsetX(-14);
    }
    return gesture.activeOffsetX(14);
  }, [
    commitSwipe,
    dragX,
    isOutgoing,
    markDragMoved,
    onBubbleGestureEnd,
    onBubbleGestureStart,
    panEnabled,
  ]);

  const wantsTriple = Boolean(onTripleTapTranslate) && !disabled;
  const wantsDouble = doubleTapEnabled && !disabled;

  const doubleTapDisabled = !wantsDouble;
  const onJsDoubleTapReply = useCallback(() => {
    triggerReply(onQuickReply);
  }, [onQuickReply]);
  const doubleTap = useMemo(
    () => createDoubleTapReplyGesture(onJsDoubleTapReply, doubleTapDisabled),
    [doubleTapDisabled, onJsDoubleTapReply]
  );

  const scheduleTriple = useCallback(() => {
    if (onTripleTapTranslate) {
      triggerTripleTranslate(onTripleTapTranslate);
    }
  }, [onTripleTapTranslate]);

  const tripleTap = useMemo(() => {
    if (!wantsTriple) {
      return Gesture.Tap().numberOfTaps(1).enabled(false);
    }
    return Gesture.Tap()
      .numberOfTaps(3)
      .maxDuration(520)
      .onEnd(() => {
        runOnJS(scheduleTriple)();
      });
  }, [scheduleTriple, wantsTriple]);

  const stubPan = useMemo(() => Gesture.Pan().enabled(false), []);

  /** Web: RNGH multi-tap is flaky; keep click-sequence wrapping inside the pan layer. */
  const useWebMultiTap = Platform.OS === 'web' && (wantsDouble || wantsTriple);
  const innerContent = useMemo(() => {
    if (!useWebMultiTap) {
      return children;
    }
    return (
      <WebMultiTapWrap
        onQuickReply={wantsDouble ? onQuickReply : undefined}
        onTriple={wantsTriple ? onTripleTapTranslate : undefined}
      >
        {children}
      </WebMultiTapWrap>
    );
  }, [children, useWebMultiTap, wantsDouble, wantsTriple, onQuickReply, onTripleTapTranslate]);

  const composed = useMemo(() => {
    if (Platform.OS === 'web') {
      return panEnabled ? pan : stubPan;
    }
    const p = panEnabled ? pan : stubPan;
    if (wantsTriple) {
      if (wantsDouble) {
        /** Double-tap reply before triple-tap translate — otherwise triple waits for a 3rd tap and blocks reply. */
        if (panEnabled) {
          return Gesture.Exclusive(p, doubleTap, tripleTap);
        }
        return Gesture.Exclusive(doubleTap, tripleTap);
      }
      if (panEnabled) {
        return Gesture.Exclusive(p, tripleTap);
      }
      return tripleTap;
    }
    if (doubleTapDisabled) {
      return p;
    }
    if (!panEnabled) {
      return doubleTap;
    }
    return Gesture.Exclusive(p, doubleTap);
  }, [doubleTap, doubleTapDisabled, pan, panEnabled, stubPan, tripleTap, wantsDouble, wantsTriple]);

  const outerClipStyle = Platform.OS === 'web' ? styles.clipWeb : styles.clip;

  const bubbleStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: dragX.value }],
  }));

  const hintStyle = useAnimatedStyle(() => {
    if (isOutgoing) {
      return {
        opacity: interpolate(dragX.value, [0, -24, -MAX_DRAG], [0, 0.45, 1], Extrapolation.CLAMP),
      };
    }
    return {
      opacity: interpolate(dragX.value, [0, 24, MAX_DRAG], [0, 0.45, 1], Extrapolation.CLAMP),
    };
  });

  const webBubblePointerHandlers =
    Platform.OS === 'web' && bubbleInteraction
      ? ({
          onPointerDown: () => {
            dragMovedRef.current = false;
            onBubbleGestureStart();
          },
          onPointerUp: onBubbleGestureEnd,
          onPointerCancel: onBubbleGestureEnd,
        } as object)
      : null;

  if (disabled) {
    return (
      <View style={Platform.OS === 'web' ? styles.clipWeb : styles.clip} collapsable={false}>
        {children}
      </View>
    );
  }

  if (!panEnabled && doubleTapDisabled && !wantsTriple) {
    return (
      <View style={outerClipStyle} collapsable={false}>
        {innerContent}
      </View>
    );
  }

  if (!panEnabled && wantsTriple) {
    if (Platform.OS === 'web') {
      return (
        <View style={outerClipStyle} collapsable={false}>
          {innerContent}
        </View>
      );
    }
    return (
      <View style={styles.clip} collapsable={false}>
        <GestureDetector gesture={tripleTap}>
          <View collapsable={false}>{children}</View>
        </GestureDetector>
      </View>
    );
  }

  return (
    <View style={outerClipStyle}>
      {panEnabled ? (
        <Animated.View
          style={[
            styles.replyIconWrap,
            isOutgoing ? styles.replyIconWrapOutgoing : styles.replyIconWrapIncoming,
            hintStyle,
          ]}
          pointerEvents="none"
        >
          <View style={isOutgoing ? styles.replyIconFlip : undefined}>
            <Reply color="#94a3b8" size={20} strokeWidth={2.2} />
          </View>
        </Animated.View>
      ) : null}
      <GestureDetector gesture={composed}>
        <Animated.View
          style={[styles.fore, bubbleStyle]}
          collapsable={false}
          {...webBubblePointerHandlers}
        >
          {innerContent}
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({
  clip: {
    position: 'relative',
    overflow: 'hidden',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    borderRadius: 8,
  },
  clipWeb: {
    position: 'relative',
    alignSelf: 'flex-start',
    maxWidth: '100%',
    overflow: 'visible',
    backgroundColor: 'transparent',
    ...CHAT_BUBBLE_WEB_FLAT,
  },
  webPressWrap: {
    alignSelf: 'stretch',
    backgroundColor: 'transparent',
  },
  replyIconWrap: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 28,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  replyIconWrapIncoming: {
    left: 4,
  },
  replyIconWrapOutgoing: {
    right: 4,
  },
  replyIconFlip: {
    transform: [{ scaleX: -1 }],
  },
  fore: {
    position: 'relative',
    zIndex: 2,
    backgroundColor: 'transparent',
    ...CHAT_BUBBLE_WEB_FLAT,
  },
});
