import AsyncStorage from '@react-native-async-storage/async-storage';

const THEME_KEY = 'circle_theme_v1';

export async function loadThemePref() {
  try {
    const v = await AsyncStorage.getItem(THEME_KEY);
    return v === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export async function saveThemePref(theme) {
  try {
    await AsyncStorage.setItem(THEME_KEY, theme === 'dark' ? 'dark' : 'light');
  } catch {
    /* ignore local storage errors */
  }
}
