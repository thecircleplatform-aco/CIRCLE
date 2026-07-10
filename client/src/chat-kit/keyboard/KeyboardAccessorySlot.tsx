import React, { useEffect, useRef } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import {
  KEYBOARD_PANEL_SLIDE_PX,
  keyboardPanelSpring,
} from './keyboardPanelMotion';

type Props = {
  children: React.ReactNode;
  visible?: boolean;
  onExitComplete?: () => void;
  onLayout?: (height: number) => void;
};

export function KeyboardAccessorySlot({
  children,
  visible = true,
  onExitComplete,
  onLayout,
}: Props) {
  const progress = useSharedValue(visible ? 1 : 0);
  const mountedRef = useRef(true);
  const exitCbRef = useRef(onExitComplete);
  exitCbRef.current = onExitComplete;

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    const finishExit = () => {
      if (mountedRef.current) exitCbRef.current?.();
    };

    progress.value = withSpring(visible ? 1 : 0, keyboardPanelSpring, (finished) => {
      if (finished && !visible) {
        runOnJS(finishExit)();
      }
    });
  }, [visible, progress]);

  const motionStyle = useAnimatedStyle(() => {
    const p = progress.value;
    return {
      opacity: p,
      transform: [
        { translateY: (1 - p) * KEYBOARD_PANEL_SLIDE_PX },
        { scale: 0.965 + p * 0.035 },
      ],
    };
  });

  const handleLayout = (e: LayoutChangeEvent) => {
    onLayout?.(e.nativeEvent.layout.height);
  };

  return (
    <Animated.View style={[styles.wrap, motionStyle]} onLayout={handleLayout}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    width: '100%',
  },
});
