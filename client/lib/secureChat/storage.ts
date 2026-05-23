import AsyncStorage from '@react-native-async-storage/async-storage';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

import { decryptPayload, encryptPayload, hashSecret, randomBytes } from './crypto';
import {
  DEFAULT_GLOBAL_SETTINGS,
  type SecureChatPersistedBlob,
} from './types';

const BLOB_KEY = 'circle_secure_chat_blob_v1';
const SALT_KEY = 'circle_secure_chat_salt_v1';
const PIN_HASH_KEY = 'circle_secure_chat_pin_hash_v1';
const PASSWORD_HASH_KEY = 'circle_secure_chat_password_hash_v1';
const RECOVERY_HASH_KEY = 'circle_secure_chat_recovery_hash_v1';
const MASTER_KEY_KEY = 'circle_secure_chat_master_key_v1';

let memoryMasterKey: string | null = null;
let memoryBlob: SecureChatPersistedBlob | null = null;

async function secureSet(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      await SecureStore.setItemAsync(key, value);
      return;
    } catch {
      await AsyncStorage.setItem(`__secure__${key}`, value);
      return;
    }
  }
  await SecureStore.setItemAsync(key, value, {
    keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
}

async function secureGet(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    try {
      return await SecureStore.getItemAsync(key);
    } catch {
      return AsyncStorage.getItem(`__secure__${key}`);
    }
  }
  return SecureStore.getItemAsync(key);
}

async function secureDelete(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    try {
      await SecureStore.deleteItemAsync(key);
    } catch {
      await AsyncStorage.removeItem(`__secure__${key}`);
    }
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export async function ensureSalt(): Promise<string> {
  let salt = await secureGet(SALT_KEY);
  if (!salt) {
    const bytes = await randomBytes(16);
    salt = Array.from(bytes)
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
    await secureSet(SALT_KEY, salt);
  }
  return salt;
}

export async function hasPinConfigured(): Promise<boolean> {
  return Boolean(await secureGet(PIN_HASH_KEY));
}

export async function hasPasswordConfigured(): Promise<boolean> {
  return Boolean(await secureGet(PASSWORD_HASH_KEY));
}

export async function setPinSecret(pin: string): Promise<void> {
  const salt = await ensureSalt();
  const hash = await hashSecret(pin, `pin:${salt}`);
  await secureSet(PIN_HASH_KEY, hash);
}

export async function setPasswordSecret(password: string): Promise<void> {
  const salt = await ensureSalt();
  const hash = await hashSecret(password, `pw:${salt}`);
  await secureSet(PASSWORD_HASH_KEY, hash);
}

export async function setRecoverySecret(answer: string): Promise<void> {
  const salt = await ensureSalt();
  const hash = await hashSecret(answer.trim().toLowerCase(), `recovery:${salt}`);
  await secureSet(RECOVERY_HASH_KEY, hash);
}

export async function verifyPin(pin: string): Promise<boolean> {
  const stored = await secureGet(PIN_HASH_KEY);
  if (!stored) return false;
  const salt = await ensureSalt();
  const hash = await hashSecret(pin, `pin:${salt}`);
  return hash === stored;
}

export async function verifyPassword(password: string): Promise<boolean> {
  const stored = await secureGet(PASSWORD_HASH_KEY);
  if (!stored) return false;
  const salt = await ensureSalt();
  const hash = await hashSecret(password, `pw:${salt}`);
  return hash === stored;
}

export async function verifyRecovery(answer: string): Promise<boolean> {
  const stored = await secureGet(RECOVERY_HASH_KEY);
  if (!stored) return false;
  const salt = await ensureSalt();
  const hash = await hashSecret(answer.trim().toLowerCase(), `recovery:${salt}`);
  return hash === stored;
}

export async function establishMasterSession(unlockSecret: string): Promise<void> {
  const salt = await ensureSalt();
  const master = await hashSecret(unlockSecret, `session:${salt}`);
  memoryMasterKey = master;
  await secureSet(MASTER_KEY_KEY, master);
}

export function getMemoryMasterKey(): string | null {
  return memoryMasterKey;
}

export function clearMemorySecrets(): void {
  memoryMasterKey = null;
  memoryBlob = null;
}

export async function loadEncryptedBlob(): Promise<SecureChatPersistedBlob> {
  if (memoryBlob && memoryMasterKey) return memoryBlob;

  const raw = await secureGet(BLOB_KEY);
  if (!raw) {
    memoryBlob = { version: 1, chats: {}, global: { ...DEFAULT_GLOBAL_SETTINGS } };
    return memoryBlob;
  }

  const master = memoryMasterKey ?? (await secureGet(MASTER_KEY_KEY));
  if (!master) {
    memoryBlob = { version: 1, chats: {}, global: { ...DEFAULT_GLOBAL_SETTINGS } };
    return memoryBlob;
  }

  try {
    const json = await decryptPayload(raw, master);
    memoryBlob = JSON.parse(json) as SecureChatPersistedBlob;
    memoryMasterKey = master;
    return memoryBlob;
  } catch {
    memoryBlob = { version: 1, chats: {}, global: { ...DEFAULT_GLOBAL_SETTINGS } };
    return memoryBlob;
  }
}

export async function saveEncryptedBlob(blob: SecureChatPersistedBlob): Promise<void> {
  const master = memoryMasterKey ?? (await secureGet(MASTER_KEY_KEY));
  if (!master) {
    throw new Error('session_expired');
  }
  const json = JSON.stringify(blob);
  const enc = await encryptPayload(json, master);
  await secureSet(BLOB_KEY, enc);
  memoryBlob = blob;
}

export async function wipeSecureChatStorage(): Promise<void> {
  clearMemorySecrets();
  await Promise.all([
    secureDelete(BLOB_KEY),
    secureDelete(PIN_HASH_KEY),
    secureDelete(PASSWORD_HASH_KEY),
    secureDelete(RECOVERY_HASH_KEY),
    secureDelete(MASTER_KEY_KEY),
    secureDelete(SALT_KEY),
  ]);
}

export async function restoreSessionFromStore(): Promise<boolean> {
  const master = await secureGet(MASTER_KEY_KEY);
  if (!master) return false;
  memoryMasterKey = master;
  try {
    await loadEncryptedBlob();
    return true;
  } catch {
    memoryMasterKey = null;
    return false;
  }
}
