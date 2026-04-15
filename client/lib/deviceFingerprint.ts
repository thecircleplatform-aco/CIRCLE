import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Crypto from 'expo-crypto';
import { Platform } from 'react-native';

const DEVICE_FP_KEY = 'circle.deviceFingerprint.v1';

function buildSeed(): string {
  const constants = (Platform.constants as Record<string, unknown> | undefined) ?? {};
  const webUa =
    Platform.OS === 'web' && typeof navigator !== 'undefined' ? navigator.userAgent || '' : '';
  return JSON.stringify({
    platform: Platform.OS,
    version: Platform.Version,
    model: String(constants.Model ?? ''),
    brand: String(constants.Brand ?? ''),
    fingerprint: String(constants.Fingerprint ?? ''),
    ua: webUa,
  });
}

export async function getOrCreateDeviceFingerprint(): Promise<string> {
  const existing = await AsyncStorage.getItem(DEVICE_FP_KEY);
  if (existing && existing.length > 12) return existing;

  const entropy = `${Date.now()}-${Math.random()}-${buildSeed()}`;
  const hash = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, entropy);
  await AsyncStorage.setItem(DEVICE_FP_KEY, hash);
  return hash;
}
