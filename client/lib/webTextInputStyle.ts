import { Platform, type TextStyle } from 'react-native';

/**
 * RN Web / WebView2: remove browser focus rings, autofill chrome, and opaque input
 * backgrounds that render as black or yellow boxes inside styled field shells.
 */
export function webTextInputChromeFix(theme?: { text?: string }): TextStyle | undefined {
  if (Platform.OS !== 'web') return undefined;
  return {
    flex: 1,
    backgroundColor: 'transparent',
    borderWidth: 0,
    outlineStyle: 'none',
    outlineWidth: 0,
    outlineColor: 'transparent',
    boxShadow: 'none',
    ...(theme?.text ? { caretColor: theme.text } : null),
  } as unknown as TextStyle;
}
