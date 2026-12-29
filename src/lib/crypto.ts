import type { EncryptedEnvelope } from '../types/diary';

const PBKDF2_ITERATIONS = 600_000;
const VERIFIER_PLAINTEXT = 'VAGDIARIO_VERIFIER_V1';

function toArrayBuffer(bytes: Uint8Array): ArrayBuffer {
  return bytes.slice().buffer;
}

function toBase64(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 1) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

export function generateSalt(): Uint8Array {
  return crypto.getRandomValues(new Uint8Array(16));
}

export async function deriveKey(
  password: string,
  salt: Uint8Array,
  iterations = PBKDF2_ITERATIONS,
): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    'raw',
    encoder.encode(password),
    'PBKDF2',
    false,
    ['deriveKey'],
  );

  return crypto.subtle.deriveKey(
    {
      name: 'PBKDF2',
      salt: toArrayBuffer(salt),
      iterations,
      hash: 'SHA-256',
    },
    keyMaterial,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

export async function encryptJson<T>(key: CryptoKey, data: T): Promise<EncryptedEnvelope> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(JSON.stringify(data));
  const encryptedBuffer = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    encoded,
  );

  return {
    v: 1,
    iv: toBase64(iv),
    ciphertext: toBase64(new Uint8Array(encryptedBuffer)),
  };
}

export async function decryptJson<T>(key: CryptoKey, envelope: EncryptedEnvelope): Promise<T> {
  if (!envelope || envelope.v !== 1 || typeof envelope.iv !== 'string' || typeof envelope.ciphertext !== 'string') {
    throw new Error('Envelope criptográfico inválido.');
  }
  const iv = fromBase64(envelope.iv);
  if (iv.byteLength !== 12) {
    throw new Error('IV criptográfico inválido.');
  }
  const ciphertext = fromBase64(envelope.ciphertext);
  const decryptedBuffer = await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: toArrayBuffer(iv) },
    key,
    toArrayBuffer(ciphertext),
  );
  const decoded = new TextDecoder().decode(decryptedBuffer);
  return JSON.parse(decoded) as T;
}

export async function createVerifier(key: CryptoKey): Promise<EncryptedEnvelope> {
  return encryptJson(key, VERIFIER_PLAINTEXT);
}

export async function verifyPasswordKey(
  key: CryptoKey,
  verifier: EncryptedEnvelope,
): Promise<boolean> {
  try {
    const result = await decryptJson<string>(key, verifier);
    return result === VERIFIER_PLAINTEXT;
  } catch {
    return false;
  }
}

export function encodeSalt(salt: Uint8Array): string {
  return toBase64(salt);
}

export function decodeSalt(saltBase64: string): Uint8Array {
  return fromBase64(saltBase64);
}

export { PBKDF2_ITERATIONS };
