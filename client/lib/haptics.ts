import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

/** Light tap for likes, saves, and other small UI confirmations */
export function uiImpactLight(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  } catch {
    /* ignore */
  }
}

/** Light tap for double-tap reply recognition */
export function replyHapticLight(): void {
  uiImpactLight();
}

/** Stronger feedback when swipe passes threshold or reply commits */
export function replyHapticCommit(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  } catch {
    /* ignore */
  }
}

/** Selection feedback for lightweight tab changes */
export function navSelectionHaptic(): void {
  if (Platform.OS === 'web') return;
  try {
    void Haptics.selectionAsync();
  } catch {
    /* ignore */
  }
}
