import * as LocalAuthentication from 'expo-local-authentication';
import { Platform } from 'react-native';

export type BiometricCapability = {
  available: boolean;
  hasHardware: boolean;
  enrolled: boolean;
  /** fingerprint | facial | iris | unknown */
  primaryType: 'fingerprint' | 'facial' | 'iris' | 'unknown';
};

export async function getBiometricCapability(): Promise<BiometricCapability> {
  if (Platform.OS === 'web') {
    return {
      available: false,
      hasHardware: false,
      enrolled: false,
      primaryType: 'unknown',
    };
  }
  const hasHardware = await LocalAuthentication.hasHardwareAsync();
  const enrolled = await LocalAuthentication.isEnrolledAsync();
  const types = await LocalAuthentication.supportedAuthenticationTypesAsync();
  let primaryType: BiometricCapability['primaryType'] = 'unknown';
  if (types.includes(LocalAuthentication.AuthenticationType.FINGERPRINT)) {
    primaryType = 'fingerprint';
  } else if (types.includes(LocalAuthentication.AuthenticationType.FACIAL_RECOGNITION)) {
    primaryType = 'facial';
  } else if (types.includes(LocalAuthentication.AuthenticationType.IRIS)) {
    primaryType = 'iris';
  }
  return {
    available: hasHardware && enrolled,
    hasHardware,
    enrolled,
    primaryType,
  };
}

export async function promptBiometricUnlock(reason = 'Unlock secure chat'): Promise<boolean> {
  const cap = await getBiometricCapability();
  if (!cap.available) return false;

  const result = await LocalAuthentication.authenticateAsync({
    promptMessage: reason,
    cancelLabel: 'Cancel',
    disableDeviceFallback: false,
    fallbackLabel: Platform.OS === 'ios' ? 'Use passcode' : undefined,
  });
  return result.success;
}

export function biometricLabel(type: BiometricCapability['primaryType']): string {
  switch (type) {
    case 'fingerprint':
      return 'Fingerprint';
    case 'facial':
      return 'Face ID';
    case 'iris':
      return 'Iris';
    default:
      return 'Biometric';
  }
}
