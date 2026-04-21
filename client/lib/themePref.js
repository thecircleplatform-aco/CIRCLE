import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'circle_theme_v1';

export async function loadThemePref() {
  try {
    const v = await AsyncStorage.getItem(THEME_KEY);
    if (v === 'light' || v === 'dark' || v === 'system') return v;
    return 'system';
  } catch {
    return 'system';
  }
}

export async function saveThemePref(theme) {
  try {
    const next = theme === 'light' || theme === 'dark' || theme === 'system' ? theme : 'system';
    await AsyncStorage.setItem(THEME_KEY, next);
  } catch {
    /* ignore local storage errors */
  }
}
