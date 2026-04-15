import React, { useCallback, useMemo, type ComponentType } from 'react';
import { Platform, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';

import { replyHapticLight } from '../../lib/haptics';

type WebDblProps = React.ComponentProps<typeof View> & {
  onDoubleClick?: () => void;
};
const WebDblView = View as unknown as ComponentType<WebDblProps>;

export type DoubleTapReplyHandlerProps = {
  children: React.ReactNode;
  onReply: () => void;
  disabled?: boolean;
};

function fireReply(onReply: () => void) {
  replyHapticLight();
  onReply();
}

/**
 * Double-tap (native) / double-click (web) to trigger quick reply.
 * Use inside {@link SwipeableMessageBubble} or standalone on text rows.
 */
export function DoubleTapReplyHandler({ children, onReply, disabled }: DoubleTapReplyHandlerProps) {
  /** Must not pass `onReply` as a runOnJS argument — functions are not serializable from the UI worklet. */
  const scheduleFireReply = useCallback(() => {
    fireReply(onReply);
  }, [onReply]);

  const gesture = useMemo(() => {
    if (disabled) {
      return Gesture.Tap().enabled(false);
    }
    return Gesture.Tap()
      .numberOfTaps(2)
      .maxDuration(320)
      .onEnd(() => {
        runOnJS(scheduleFireReply)();
      });
  }, [disabled, scheduleFireReply]);

  if (Platform.OS === 'web') {
    return (
      <WebDblView
        onDoubleClick={disabled ? undefined : () => fireReply(onReply)}
        style={webStyles.wrap}
        collapsable={false}
      >
        {children}
      </WebDblView>
    );
  }

  return (
    <GestureDetector gesture={gesture}>
      <View style={webStyles.wrap} collapsable={false}>
        {children}
      </View>
    </GestureDetector>
  );
}

/** RNGH tap gesture for composing with swipe (Exclusive / Simultaneous). */
export function createDoubleTapReplyGesture(
  /** Called on the JS thread; must be a zero-arg fn (do not pass callbacks through runOnJS as arguments). */
  onJsDoubleTapReply: () => void,
  disabled?: boolean
) {
  if (disabled) {
    return Gesture.Tap().numberOfTaps(1).enabled(false);
  }
  return Gesture.Tap()
    .numberOfTaps(2)
    .maxDuration(320)
    .onEnd(() => {
      runOnJS(onJsDoubleTapReply)();
    });
}

const webStyles = {
  wrap: { alignSelf: 'stretch' as const },
};
