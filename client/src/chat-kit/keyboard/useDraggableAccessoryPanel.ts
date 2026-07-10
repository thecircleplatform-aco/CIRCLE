import { useCallback, useEffect, useRef } from 'react';
import { Gesture } from 'react-native-gesture-handler';
import {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { chatAccessoryPanelHeight } from './useChatKeyboardSlot';
import { keyboardPanelDragSpring, keyboardPanelSpring } from './keyboardPanelMotion';

type Options = {
  variant?: 'keyboard' | 'media';
  maxHeight?: number;
  onFullscreenChange?: (full: boolean) => void;
};

export function useDraggableAccessoryPanel(
  windowHeight: number,
  onClose?: () => void,
  options?: Options
) {
  const variant = options?.variant ?? 'keyboard';
  const defaultH = chatAccessoryPanelHeight(windowHeight);
  const maxH = options?.maxHeight ?? Math.round(windowHeight * 0.92);
  const panelHeight = useSharedValue(defaultH);
  const dragStart = useSharedValue(defaultH);
  const fullscreenRef = useSharedValue(0);
  const onFullscreenChangeRef = useRef(options?.onFullscreenChange);
  onFullscreenChangeRef.current = options?.onFullscreenChange;

  const fullscreenThreshold = defaultH + (maxH - defaultH) * 0.52;

  const notifyFullscreen = useCallback((full: boolean) => {
    onFullscreenChangeRef.current?.(full);
  }, []);

  useEffect(() => {
    panelHeight.value = withSpring(defaultH, keyboardPanelSpring);
    fullscreenRef.value = 0;
  }, [defaultH, panelHeight, fullscreenRef]);

  const panGesture = Gesture.Pan()
    .activeOffsetY([-6, 6])
    .onBegin(() => {
      dragStart.value = panelHeight.value;
    })
    .onUpdate((e) => {
      const next = dragStart.value - e.translationY;
      const minH = variant === 'media' ? defaultH * 0.5 : defaultH * 0.42;
      panelHeight.value = Math.min(maxH, Math.max(minH, next));
      const full = panelHeight.value >= fullscreenThreshold ? 1 : 0;
      if (full !== fullscreenRef.value) {
        fullscreenRef.value = full;
        runOnJS(notifyFullscreen)(full === 1);
      }
    })
    .onEnd((e) => {
      const h = panelHeight.value;
      const dismissH = variant === 'media' ? defaultH * 0.62 : defaultH * 0.58;

      if (e.velocityY > 720 || h < dismissH) {
        if (onClose) runOnJS(onClose)();
        else panelHeight.value = withSpring(defaultH, keyboardPanelDragSpring);
        return;
      }

      const expandSnap = variant === 'media' ? fullscreenThreshold - 12 : (defaultH + maxH) * 0.52;
      if (e.velocityY < -720 || h >= expandSnap) {
        panelHeight.value = withSpring(maxH, keyboardPanelDragSpring);
        fullscreenRef.value = 1;
        runOnJS(notifyFullscreen)(true);
        return;
      }

      panelHeight.value = withSpring(defaultH, keyboardPanelDragSpring);
      fullscreenRef.value = 0;
      runOnJS(notifyFullscreen)(false);
    });

  const panelStyle = useAnimatedStyle(() => ({
    height: panelHeight.value,
  }));

  const resetHeight = useCallback(() => {
    panelHeight.value = withSpring(defaultH, keyboardPanelSpring);
    fullscreenRef.value = 0;
    onFullscreenChangeRef.current?.(false);
  }, [defaultH, panelHeight, fullscreenRef]);

  return { panGesture, panelStyle, defaultH, maxH, resetHeight };
}
