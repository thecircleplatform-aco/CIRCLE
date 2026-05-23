import { useEffect, useMemo, useState } from 'react';
import { Dimensions, Keyboard, Platform, type KeyboardEvent, type ViewStyle } from 'react-native';

/** Extra breathing room between composer and keyboard top (Android OEM toolbars, etc.). */
const ANDROID_KEYBOARD_GAP = 10;

/**
 * iOS: KAV padding. Android: `adjustPan` + explicit footer lift (see `useChatFooterLift`).
 */
export function chatKeyboardAvoidingBehavior(): 'padding' | undefined {
  return Platform.OS === 'ios' ? 'padding' : undefined;
}

/** Keyboard height from the bottom of the screen (Android). */
export function useChatKeyboardBottomOffset(): number {
  const [offset, setOffset] = useState(0);

  useEffect(() => {
    if (Platform.OS !== 'android') return undefined;

    const onShow = (e: KeyboardEvent) => {
      const { height, screenY } = e.endCoordinates;
      const screenH = Dimensions.get('screen').height;
      const fromBottom = Math.max(0, screenH - screenY);
      setOffset(Math.max(height, fromBottom) + ANDROID_KEYBOARD_GAP);
    };
    const onHide = () => setOffset(0);

    const showSub = Keyboard.addListener('keyboardDidShow', onShow);
    const hideSub = Keyboard.addListener('keyboardDidHide', onHide);
    return () => {
      showSub.remove();
      hideSub.remove();
    };
  }, []);

  return offset;
}

/** Stable gap between the composer and the home indicator when the keyboard is closed. */
export function chatComposerBottomInset(safeBottom: number): number {
  if (Platform.OS === 'android') {
    return Math.max(safeBottom, 6) + 10;
  }
  if (Platform.OS === 'web') {
    return Math.max(safeBottom - 4, 8) + 14;
  }
  return Math.max(safeBottom - 4, 8) + 14;
}

/** Footer spacing — lifts fully above the keyboard on Android without KAV double-padding. */
export function useChatFooterLift(safeBottom: number): ViewStyle {
  const keyboardLift = useChatKeyboardBottomOffset();

  return useMemo((): ViewStyle => {
    if (Platform.OS === 'android' && keyboardLift > 0) {
      return {
        paddingBottom: 6,
        marginBottom: keyboardLift,
      };
    }
    return { paddingBottom: chatComposerBottomInset(safeBottom) };
  }, [keyboardLift, safeBottom]);
}
