import AsyncStorage from '@react-native-async-storage/async-storage';

const POWER_SAVING_KEY = 'circle:power-saving-enabled:v1';

export async function fetchPowerSavingEnabled(): Promise<boolean> {
  try {
    const raw = await AsyncStorage.getItem(POWER_SAVING_KEY);
    return raw === '1';
  } catch {
    return false;
  }
}

export async function savePowerSavingEnabled(enabled: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(POWER_SAVING_KEY, enabled ? '1' : '0');
  } catch {
    // Keep UI responsive even if persistence fails.
  }
}
