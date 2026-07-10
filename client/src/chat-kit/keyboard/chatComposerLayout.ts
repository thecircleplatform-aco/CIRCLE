import { useEffect, useMemo, useState } from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type ViewStyle } from 'react-native';

/** ~1 mm hairline gap between composer and OS keyboard (logical px). */
export const COMPOSER_KEYBOARD_GAP = 3;
/** ~5 mm gap between composer and device bottom / home indicator. */
export const COMPOSER_FOOTER_GAP = 15;

/** Android 3-button nav often reports safeBottom=0 — infer from screen vs window. */
export function androidNavigationBarInset(): number {
  if (Platform.OS !== 'android') return 0;
  const screen = Dimensions.get('screen');
  const window = Dimensions.get('window');
  const diff = Math.max(0, screen.height - window.height);
  if (diff > 0 && diff < 120) return diff;
  return 0;
}

function deviceBottomInset(safeBottom: number): number {
  if (Platform.OS === 'android') {
    return Math.max(safeBottom, androidNavigationBarInset());
  }
  return safeBottom;
}

type KeyboardMetrics = {
  lift: number;
  visible: boolean;
};

function useChatKeyboardMetrics(): KeyboardMetrics {
  const [metrics, setMetrics] = useState<KeyboardMetrics>({ lift: 0, visible: false });

  useEffect(() => {
    const showEvt = Platform.OS === 'ios' ? 'keyboardWillShow' : 'keyboardDidShow';
    const hideEvt = Platform.OS === 'ios' ? 'keyboardWillHide' : 'keyboardDidHide';

    const onShow = (e: KeyboardEvent) => {
      const { height, screenY } = e.endCoordinates;
      if (Platform.OS === 'android') {
        const screenH = Dimensions.get('screen').height;
        const windowH = Dimensions.get('window').height;
        const fromBottom = Math.max(0, screenH - screenY);
        const keyboardH = Math.max(height, fromBottom);
        // adjustResize shrinks the window — do not stack marginBottom on top of that.
        const resizeHandled = screenH - windowH >= keyboardH * 0.4;
        setMetrics({
          visible: true,
          lift: resizeHandled ? 0 : keyboardH + COMPOSER_KEYBOARD_GAP,
        });
      } else {
        setMetrics({ visible: true, lift: height });
      }
    };
    const onHide = () => setMetrics({ lift: 0, visible: false });

    const showSub = Keyboard.addListener(showEvt, onShow);
    const hideSub = Keyboard.addListener(hideEvt, onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return metrics;
}

export function chatKeyboardAvoidingBehavior(): 'padding' | undefined {
  return Platform.OS === 'ios' ? 'padding' : undefined;
}

export function useChatKeyboardBottomOffset(): number {
  return useChatKeyboardMetrics().lift;
}

export function chatComposerBottomInset(safeBottom: number, keyboardVisible = false): number {
  if (keyboardVisible) {
    return COMPOSER_KEYBOARD_GAP;
  }
  const bottom = deviceBottomInset(safeBottom);
  if (Platform.OS === 'web') {
    return Math.max(bottom, COMPOSER_FOOTER_GAP) + COMPOSER_FOOTER_GAP;
  }
  return bottom + COMPOSER_FOOTER_GAP;
}

export type ChatFooterLiftOptions = {
  accessoryOpen?: boolean;
  /** Absolute footer overlay — use `bottom` lift instead of `marginBottom` (Fabric-safe). */
  floatingOverlay?: boolean;
};

export function useChatFooterLift(
  safeBottom: number,
  options?: ChatFooterLiftOptions
): ViewStyle {
  const { lift: keyboardLift, visible: keyboardVisible } = useChatKeyboardMetrics();
  const accessoryOpen = options?.accessoryOpen ?? false;
  const floatingOverlay = options?.floatingOverlay ?? false;

  return useMemo((): ViewStyle => {
    if (accessoryOpen) {
      // Custom keyboard is docked to the physical screen bottom.
      return { paddingBottom: 0 };
    }

    const edgePad = chatComposerBottomInset(safeBottom, keyboardVisible && !accessoryOpen);

    if (Platform.OS === 'android') {
      if (keyboardLift > 0 && !accessoryOpen) {
        if (floatingOverlay) {
          return { paddingBottom: edgePad, bottom: keyboardLift };
        }
        return {
          paddingBottom: edgePad,
          marginBottom: keyboardLift,
        };
      }
      return { paddingBottom: edgePad };
    }
    if (Platform.OS === 'ios' && keyboardVisible && !accessoryOpen) {
      // KeyboardAvoidingView (padding) lifts the footer — only keep the hairline gap.
      return { paddingBottom: COMPOSER_KEYBOARD_GAP };
    }
    return { paddingBottom: edgePad };
  }, [keyboardLift, keyboardVisible, safeBottom, accessoryOpen, floatingOverlay]);
}
