import { LogBox, Platform, UIManager } from 'react-native';
import { enableFreeze, enableScreens } from 'react-native-screens';

let configured = false;

/**
 * One-time native tuning for screen transitions, memory, and Android layout conflicts.
 */
export function configurePremiumNativeApp(): void {
  if (configured) return;
  configured = true;

  enableScreens(true);
  // Freeze + fast refresh can leave a null JS context on Android dev client.
  if (!(typeof __DEV__ !== 'undefined' && __DEV__)) {
    enableFreeze(true);
  }

  if (Platform.OS === 'android') {
    if (UIManager.setLayoutAnimationEnabledExperimental) {
      UIManager.setLayoutAnimationEnabledExperimental(false);
    }
  }

  if (typeof __DEV__ !== 'undefined' && __DEV__) {
    LogBox.ignoreLogs([
      'Sending `onAnimatedValueUpdate`',
      'Require cycle:',
      'Non-serializable values were found in the navigation state',
    ]);
  }
}
