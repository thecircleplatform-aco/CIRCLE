import * as ExpoCrypto from 'expo-crypto';
import { Platform } from 'react-native';

const ENC_PREFIX = 'csc1:';

function bytesToBase64(bytes: Uint8Array): string {
  if (typeof btoa === 'function') {
    let binary = '';
    for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]!);
    return btoa(binary);
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  let out = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i]!;
    const b = bytes[i + 1];
    const c = bytes[i + 2];
    out += chars[a >> 2];
    out += chars[((a & 3) << 4) | ((b ?? 0) >> 4)];
    out += b !== undefined ? chars[((b & 15) << 2) | ((c ?? 0) >> 6)] : '=';
    out += c !== undefined ? chars[c & 63] : '=';
  }
  return out;
}

function base64ToBytes(b64: string): Uint8Array {
  if (typeof atob === 'function') {
    const bin = atob(b64);
    const out = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
    return out;
  }
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const clean = b64.replace(/=+$/, '');
  const len = clean.length;
  const outLen = Math.floor((len * 3) / 4);
  const out = new Uint8Array(outLen);
  let j = 0;
  for (let i = 0; i < len; i += 4) {
    const a = chars.indexOf(clean[i]!);
    const b = chars.indexOf(clean[i + 1]!);
    const c = chars.indexOf(clean[i + 2] ?? '=');
    const d = chars.indexOf(clean[i + 3] ?? '=');
    out[j++] = (a << 2) | (b >> 4);
    if (clean[i + 2] && clean[i + 2] !== '=') out[j++] = ((b & 15) << 4) | (c >> 2);
    if (clean[i + 3] && clean[i + 3] !== '=') out[j++] = ((c & 3) << 6) | d;
  }
  return out.subarray(0, j);
}

function getSubtle(): SubtleCrypto | null {
  const c = globalThis.crypto;
  if (c && typeof c.subtle !== 'undefined') return c.subtle;
  return null;
}

export async function randomBytes(length: number): Promise<Uint8Array> {
  const subtle = getSubtle();
  if (subtle) {
    const buf = new Uint8Array(length);
    globalThis.crypto.getRandomValues(buf);
    return buf;
  }
  const hex = await ExpoCrypto.getRandomBytesAsync(length);
  return hex;
}

export async function hashSecret(input: string, salt: string): Promise<string> {
  return ExpoCrypto.digestStringAsync(ExpoCrypto.CryptoDigestAlgorithm.SHA256, `${salt}:${input}`);
}

export async function deriveMasterKey(passphrase: string, salt: string): Promise<string> {
  return hashSecret(passphrase, `master:${salt}`);
}

async function importAesKey(keyMaterial: string): Promise<CryptoKey | null> {
  const subtle = getSubtle();
  if (!subtle) return null;
  const raw = await ExpoCrypto.digestStringAsync(
    ExpoCrypto.CryptoDigestAlgorithm.SHA256,
    keyMaterial
  );
  const keyBytes = new Uint8Array(32);
  for (let i = 0; i < 32; i++) {
    keyBytes[i] = parseInt(raw.slice(i * 2, i * 2 + 2), 16);
  }
  return subtle.importKey('raw', keyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt']);
}

async function fallbackEncrypt(plaintext: string, keyMaterial: string): Promise<string> {
  const iv = await randomBytes(12);
  const keyHash = await hashSecret(keyMaterial, 'fb');
  const data = new TextEncoder().encode(plaintext);
  const out = new Uint8Array(iv.length + data.length);
  out.set(iv, 0);
  for (let i = 0; i < data.length; i++) {
    const k = keyHash.charCodeAt(i % keyHash.length) ^ iv[i % iv.length]!;
    out[iv.length + i] = data[i]! ^ k;
  }
  return ENC_PREFIX + 'fb:' + bytesToBase64(out);
}

async function fallbackDecrypt(ciphertext: string, keyMaterial: string): Promise<string> {
  const raw = ciphertext.slice(ENC_PREFIX.length + 3);
  const bytes = base64ToBytes(raw);
  const iv = bytes.subarray(0, 12);
  const enc = bytes.subarray(12);
  const keyHash = await hashSecret(keyMaterial, 'fb');
  const dec = new Uint8Array(enc.length);
  for (let i = 0; i < enc.length; i++) {
    const k = keyHash.charCodeAt(i % keyHash.length) ^ iv[i % iv.length]!;
    dec[i] = enc[i]! ^ k;
  }
  return new TextDecoder().decode(dec);
}

export async function encryptPayload(plaintext: string, keyMaterial: string): Promise<string> {
  const subtle = getSubtle();
  const key = await importAesKey(keyMaterial);
  if (!subtle || !key) return fallbackEncrypt(plaintext, keyMaterial);

  const iv = await randomBytes(12);
  const encoded = new TextEncoder().encode(plaintext);
  const cipher = await subtle.encrypt({ name: 'AES-GCM', iv }, key, encoded);
  const combined = new Uint8Array(iv.length + cipher.byteLength);
  combined.set(iv, 0);
  combined.set(new Uint8Array(cipher), iv.length);
  return ENC_PREFIX + 'gc:' + bytesToBase64(combined);
}

export async function decryptPayload(ciphertext: string, keyMaterial: string): Promise<string> {
  if (!ciphertext.startsWith(ENC_PREFIX)) {
    throw new Error('Invalid secure payload');
  }
  if (ciphertext.startsWith(ENC_PREFIX + 'fb:')) {
    return fallbackDecrypt(ciphertext, keyMaterial);
  }
  const subtle = getSubtle();
  const key = await importAesKey(keyMaterial);
  if (!subtle || !key) return fallbackDecrypt(ciphertext, keyMaterial);

  const raw = ciphertext.slice(ENC_PREFIX.length + 3);
  const bytes = base64ToBytes(raw);
  const iv = bytes.subarray(0, 12);
  const data = bytes.subarray(12);
  const plain = await subtle.decrypt({ name: 'AES-GCM', iv }, key, data);
  return new TextDecoder().decode(plain);
}

export function pinMeetsRequirements(pin: string): boolean {
  return /^\d{4,8}$/.test(pin);
}

export function passwordMeetsRequirements(pw: string): boolean {
  return pw.length >= 8;
}

/** Never log secrets — safe error messages only. */
export function secureErrorMessage(code: string): string {
  switch (code) {
    case 'wrong_pin':
      return 'Incorrect PIN. Try again.';
    case 'wrong_password':
      return 'Incorrect password. Try again.';
    case 'biometric_failed':
      return 'Biometric unlock failed. Use your PIN or password.';
    case 'biometric_unavailable':
      return Platform.OS === 'web'
        ? 'Biometrics are not available in this browser. Use PIN or password.'
        : 'Biometrics are not available on this device.';
    case 'session_expired':
      return 'Your secure session expired. Unlock again.';
    case 'corrupted':
      return 'Secure data could not be read. You may need to reset secure chat settings.';
    case 'locked_out':
      return 'Too many attempts. Wait a moment and try again.';
    default:
      return 'Something went wrong. Please try again.';
  }
}
