import AsyncStorage from '@react-native-async-storage/async-storage';

import type { PublicCircleWizardState } from './circleStudioPublicWizard';

const KEY = (userId: string) => `circle_studio_public_wizard_${userId}`;

export async function loadPublicCircleWizard(userId: string): Promise<PublicCircleWizardState | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY(userId));
    if (!raw) return null;
    return JSON.parse(raw) as PublicCircleWizardState;
  } catch {
    return null;
  }
}

export async function savePublicCircleWizard(
  userId: string,
  state: PublicCircleWizardState | null
): Promise<void> {
  try {
    if (!state) {
      await AsyncStorage.removeItem(KEY(userId));
      return;
    }
    await AsyncStorage.setItem(KEY(userId), JSON.stringify(state));
  } catch {
    /* optional */
  }
}

export async function clearPublicCircleWizard(userId: string): Promise<void> {
  await savePublicCircleWizard(userId, null);
}
