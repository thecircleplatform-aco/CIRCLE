import {
  useCircleAlertStore,
  type CircleAlertButton,
} from '../hooks/useCircleAlertStore';

export type { CircleAlertButton, CircleAlertButtonStyle } from '../hooks/useCircleAlertStore';

/** In-app alert with unified Circle styling (replaces system Alert.alert). */
export function showCircleAlert(
  title: string,
  message?: string,
  buttons?: CircleAlertButton[]
): void {
  useCircleAlertStore.getState().show({
    title,
    message: message ?? '',
    buttons,
  });
}
