import { openDB, type IDBPDatabase } from 'idb';
import type { DecryptedPhoto, EncryptedEnvelope, VaultData, VaultMeta } from '../types/diary';
import {
  PBKDF2_ITERATIONS,
  createVerifier,
  decodeSalt,
  decryptJson,
  deriveKey,
  encodeSalt,
  encryptJson,
  generateSalt,
  verifyPasswordKey,
} from './crypto';

const DB_NAME = 'vagdiario-db';
const DB_VERSION = 2;
const META_STORE = 'meta';
const VAULT_STORE = 'vault';
const PHOTOS_STORE = 'photos';
const VAULT_RECORD_ID = 'main';
const MAX_BACKUP_BYTES = 50 * 1024 * 1024; // 50 MB
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isValidEnvelope(value: unknown): value is EncryptedEnvelope {
  if (!isPlainRecord(value)) return false;
  if (
    (value.v !== 1 && value.v !== 2) ||
    typeof value.iv !== 'string' ||
    typeof value.ciphertext !== 'string'
  ) {
    return false;
  }
  try {
    return decodeSalt(value.iv).byteLength === 12;
  } catch {
    return false;
  }
}

const VERIFIER_AAD = 'v2:verifier';
const VAULT_AAD = 'v2:vault';
const photoAad = (id: string) => `v2:photo:${id}`;

interface VagDiarioDB {
  meta: {
    key: string;
    value: VaultMeta;
  };
  vault: {
    key: string;
    value: { id: string; envelope: EncryptedEnvelope };
  };
  photos: {
    key: string;
    value: { id: string; envelope: EncryptedEnvelope };
  };
}

let dbPromise: Promise<IDBPDatabase<VagDiarioDB>> | null = null;

function getDb(): Promise<IDBPDatabase<VagDiarioDB>> {
  if (!dbPromise) {
    dbPromise = openDB<VagDiarioDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains(META_STORE)) {
          db.createObjectStore(META_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(VAULT_STORE)) {
          db.createObjectStore(VAULT_STORE, { keyPath: 'id' });
        }
        if (!db.objectStoreNames.contains(PHOTOS_STORE)) {
          db.createObjectStore(PHOTOS_STORE, { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export function createEmptyVaultData(): VaultData {
  return {
    version: 1,
    days: {},
    places: {},
    updatedAt: new Date().toISOString(),
  };
}

export async function hasExistingVault(): Promise<boolean> {
  const db = await getDb();
  const meta = await db.get(META_STORE, 'meta');
  return Boolean(meta);
}

export async function initializeVault(
  password: string,
): Promise<{ key: CryptoKey; data: VaultData }> {
  const db = await getDb();
  const salt = generateSalt();
  const key = await deriveKey(password, salt, PBKDF2_ITERATIONS);
  const verifier = await createVerifier(key, VERIFIER_AAD);

  const meta: VaultMeta = {
    id: 'meta',
    salt: encodeSalt(salt),
    iterations: PBKDF2_ITERATIONS,
    verifier,
  };

  const data = createEmptyVaultData();
  const envelope = await encryptJson(key, data, VAULT_AAD);

  const tx = db.transaction([META_STORE, VAULT_STORE], 'readwrite');
  await tx.objectStore(META_STORE).put(meta);
  await tx.objectStore(VAULT_STORE).put({ id: VAULT_RECORD_ID, envelope });
  await tx.done;

  return { key, data };
}

export async function unlockVault(
  password: string,
): Promise<{ key: CryptoKey; data: VaultData } | null> {
  const db = await getDb();
  const meta = await db.get(META_STORE, 'meta');
  if (!meta) return null;

  const salt = decodeSalt(meta.salt);
  const key = await deriveKey(password, salt, meta.iterations);
  const valid = await verifyPasswordKey(key, meta.verifier, VERIFIER_AAD);
  if (!valid) return null;

  const record = await db.get(VAULT_STORE, VAULT_RECORD_ID);
  if (!record) {
    return { key, data: createEmptyVaultData() };
  }

  const data = await decryptJson<VaultData>(key, record.envelope, VAULT_AAD);
  return { key, data };
}

export async function saveVault(key: CryptoKey, data: VaultData): Promise<void> {
  const db = await getDb();
  const updated: VaultData = {
    ...data,
    updatedAt: new Date().toISOString(),
  };
  const envelope = await encryptJson(key, updated, VAULT_AAD);
  await db.put(VAULT_STORE, { id: VAULT_RECORD_ID, envelope });
}

export async function changeVaultPassword(
  currentPassword: string,
  newPassword: string,
  currentData: VaultData,
): Promise<CryptoKey | null> {
  const db = await getDb();
  const meta = await db.get(META_STORE, 'meta');
  if (!meta) return null;

  const oldKey = await deriveKey(currentPassword, decodeSalt(meta.salt), meta.iterations);
  const valid = await verifyPasswordKey(oldKey, meta.verifier, VERIFIER_AAD);
  if (!valid) return null;

  const newSalt = generateSalt();
  const newKey = await deriveKey(newPassword, newSalt, PBKDF2_ITERATIONS);
  const newVerifier = await createVerifier(newKey, VERIFIER_AAD);
  const newMeta: VaultMeta = {
    id: 'meta',
    salt: encodeSalt(newSalt),
    iterations: PBKDF2_ITERATIONS,
    verifier: newVerifier,
  };

  const envelope = await encryptJson(
    newKey,
    {
      ...currentData,
      updatedAt: new Date().toISOString(),
    },
    VAULT_AAD,
  );

  // Re-encrypt all stored photos with the new key
  const allPhotos = await db.getAll(PHOTOS_STORE);
  const reencryptedPhotos: Array<{ id: string; envelope: EncryptedEnvelope }> = [];
  for (const photoRecord of allPhotos) {
    const decryptedPhoto = await decryptJson<DecryptedPhoto>(
      oldKey,
      photoRecord.envelope,
      photoAad(photoRecord.id),
    );
    const newPhotoEnvelope = await encryptJson(newKey, decryptedPhoto, photoAad(photoRecord.id));
    reencryptedPhotos.push({ id: photoRecord.id, envelope: newPhotoEnvelope });
  }

  const tx = db.transaction([META_STORE, VAULT_STORE, PHOTOS_STORE], 'readwrite');
  await tx.objectStore(META_STORE).put(newMeta);
  await tx.objectStore(VAULT_STORE).put({ id: VAULT_RECORD_ID, envelope });
  const photosStore = tx.objectStore(PHOTOS_STORE);
  for (const photoRecord of reencryptedPhotos) {
    await photosStore.put(photoRecord);
  }
  await tx.done;

  return newKey;
}

export async function saveEncryptedPhoto(key: CryptoKey, photo: DecryptedPhoto): Promise<void> {
  const db = await getDb();
  const envelope = await encryptJson(key, photo, photoAad(photo.id));
  await db.put(PHOTOS_STORE, { id: photo.id, envelope });
}

export async function loadEncryptedPhotosByIds(
  key: CryptoKey,
  ids: string[],
): Promise<DecryptedPhoto[]> {
  if (ids.length === 0) return [];
  const db = await getDb();
  const results: DecryptedPhoto[] = [];

  for (const id of ids) {
    const record = await db.get(PHOTOS_STORE, id);
    if (record) {
      const photo = await decryptJson<DecryptedPhoto>(key, record.envelope, photoAad(id));
      results.push(photo);
    }
  }

  return results;
}

export async function deleteEncryptedPhoto(id: string): Promise<void> {
  const db = await getDb();
  await db.delete(PHOTOS_STORE, id);
}

export const BACKUP_FORMAT = 'meudiario-backup' as const;
export const LEGACY_BACKUP_FORMAT = 'vagdiario-backup' as const;

export interface EncryptedBackupFile {
  format: typeof BACKUP_FORMAT | typeof LEGACY_BACKUP_FORMAT;
  version: 1;
  exportedAt: string;
  meta: VaultMeta;
  payload: EncryptedEnvelope;
  photos?: Array<{ id: string; envelope: EncryptedEnvelope }>;
}

export async function exportEncryptedBackup(includePhotos = false): Promise<string> {
  const db = await getDb();
  const meta = await db.get(META_STORE, 'meta');
  const record = await db.get(VAULT_STORE, VAULT_RECORD_ID);

  if (!meta || !record) {
    throw new Error('Cofre local não encontrado.');
  }

  const photos = includePhotos ? await db.getAll(PHOTOS_STORE) : undefined;

  const backup: EncryptedBackupFile = {
    format: BACKUP_FORMAT,
    version: 1,
    exportedAt: new Date().toISOString(),
    meta,
    payload: record.envelope,
    ...(photos && photos.length > 0 ? { photos } : {}),
  };

  return JSON.stringify(backup, null, 2);
}

export async function importEncryptedBackup(
  backupJson: string,
  password: string,
): Promise<{ key: CryptoKey; data: VaultData }> {
  if (backupJson.length > MAX_BACKUP_BYTES) {
    throw new Error('Arquivo de backup excede o limite permitido (50 MB).');
  }

  const parsed = JSON.parse(backupJson) as EncryptedBackupFile;
  if (
    (parsed?.format !== BACKUP_FORMAT && parsed?.format !== LEGACY_BACKUP_FORMAT) ||
    parsed?.version !== 1 ||
    !isPlainRecord(parsed.meta) ||
    !isValidEnvelope(parsed.payload)
  ) {
    throw new Error('Arquivo de backup inválido.');
  }

  const { iterations, salt: saltStr, verifier } = parsed.meta;
  if (
    typeof iterations !== 'number' ||
    !Number.isInteger(iterations) ||
    iterations < 50_000 ||
    iterations > 1_000_000 ||
    typeof saltStr !== 'string' ||
    !isValidEnvelope(verifier)
  ) {
    throw new Error('Parâmetros criptográficos do backup inválidos.');
  }

  let salt: Uint8Array;
  try {
    salt = decodeSalt(saltStr);
  } catch {
    throw new Error('Salt do backup inválido.');
  }
  if (salt.byteLength < 16) {
    throw new Error('Salt do backup inválido.');
  }

  const importKey = await deriveKey(password, salt, iterations);
  const valid = await verifyPasswordKey(importKey, verifier, VERIFIER_AAD);
  if (!valid) {
    throw new Error('Senha incorreta para este arquivo de backup.');
  }

  const data = await decryptJson<VaultData>(importKey, parsed.payload, VAULT_AAD);
  if (!isPlainRecord(data) || !isPlainRecord(data.days) || !isPlainRecord(data.places)) {
    throw new Error('Estrutura de dados do backup inválida.');
  }

  if (data.categories !== undefined) {
    if (!Array.isArray(data.categories)) {
      throw new Error('Categorias inválidas no backup.');
    }
    for (const cat of data.categories) {
      if (
        !isPlainRecord(cat) ||
        typeof cat.id !== 'string' ||
        typeof cat.label !== 'string' ||
        typeof cat.tag !== 'string'
      ) {
        throw new Error('Categoria inválida no backup.');
      }
    }
  }

  // Validate day and place keys against prototype pollution and malformed entries
  for (const keyName of Object.keys(data.days)) {
    if (FORBIDDEN_KEYS.has(keyName) || !ISO_DATE_RE.test(keyName)) {
      throw new Error('Chave de data inválida no backup.');
    }
    const day = data.days[keyName];
    if (!isPlainRecord(day) || !Array.isArray(day.topics)) {
      throw new Error('Registro de dia inválido no backup.');
    }
    for (const topic of day.topics) {
      if (
        !isPlainRecord(topic) ||
        typeof topic.id !== 'string' ||
        typeof topic.date !== 'string' ||
        typeof topic.text !== 'string' ||
        !Array.isArray(topic.restaurantIds) ||
        !Array.isArray(topic.cityIds)
      ) {
        throw new Error('Registro de tópico inválido no backup.');
      }
    }
  }
  for (const keyName of Object.keys(data.places)) {
    if (FORBIDDEN_KEYS.has(keyName)) {
      throw new Error('Chave de local inválida no backup.');
    }
    const place = data.places[keyName];
    if (!isPlainRecord(place) || typeof place.id !== 'string' || typeof place.name !== 'string') {
      throw new Error('Registro de local inválido no backup.');
    }
  }

  // Decrypt and validate every imported photo payload
  const decryptedPhotos: DecryptedPhoto[] = [];
  if (Array.isArray(parsed.photos)) {
    for (const p of parsed.photos) {
      if (
        !isPlainRecord(p) ||
        typeof p.id !== 'string' ||
        p.id.length === 0 ||
        FORBIDDEN_KEYS.has(p.id) ||
        !isValidEnvelope(p.envelope)
      ) {
        continue;
      }
      const decryptedPhoto = await decryptJson<DecryptedPhoto>(
        importKey,
        p.envelope,
        photoAad(p.id),
      );
      if (
        !isPlainRecord(decryptedPhoto) ||
        decryptedPhoto.id !== p.id ||
        typeof decryptedPhoto.dataUrl !== 'string' ||
        !decryptedPhoto.dataUrl.startsWith('data:image/')
      ) {
        throw new Error('Registro de foto inválido no backup.');
      }
      decryptedPhotos.push(decryptedPhoto);
    }
  }

  // Upgrade KDF work factor and bind AAD (v2) when importing legacy or lower-iteration backups
  const needsUpgrade =
    iterations < PBKDF2_ITERATIONS ||
    verifier.v !== 2 ||
    parsed.payload.v !== 2;

  let activeKey = importKey;
  let sanitizedMeta: VaultMeta;
  let sanitizedPayload: EncryptedEnvelope;
  let verifiedPhotos: Array<{ id: string; envelope: EncryptedEnvelope }>;

  if (needsUpgrade) {
    const newSalt = generateSalt();
    activeKey = await deriveKey(password, newSalt, PBKDF2_ITERATIONS);
    sanitizedMeta = {
      id: 'meta',
      salt: encodeSalt(newSalt),
      iterations: PBKDF2_ITERATIONS,
      verifier: await createVerifier(activeKey, VERIFIER_AAD),
    };
    sanitizedPayload = await encryptJson(activeKey, data, VAULT_AAD);
    verifiedPhotos = [];
    for (const photo of decryptedPhotos) {
      verifiedPhotos.push({
        id: photo.id,
        envelope: await encryptJson(activeKey, photo, photoAad(photo.id)),
      });
    }
  } else {
    sanitizedMeta = {
      id: 'meta',
      salt: saltStr,
      iterations,
      verifier: {
        v: verifier.v,
        iv: verifier.iv,
        ciphertext: verifier.ciphertext,
      },
    };
    sanitizedPayload = {
      v: parsed.payload.v,
      iv: parsed.payload.iv,
      ciphertext: parsed.payload.ciphertext,
    };
    verifiedPhotos = [];
    for (const photo of decryptedPhotos) {
      verifiedPhotos.push({
        id: photo.id,
        envelope: await encryptJson(activeKey, photo, photoAad(photo.id)),
      });
    }
  }

  const db = await getDb();
  const tx = db.transaction([META_STORE, VAULT_STORE, PHOTOS_STORE], 'readwrite');
  await tx.objectStore(META_STORE).put(sanitizedMeta);
  await tx.objectStore(VAULT_STORE).put({ id: VAULT_RECORD_ID, envelope: sanitizedPayload });
  const photosStore = tx.objectStore(PHOTOS_STORE);
  await photosStore.clear();
  for (const photo of verifiedPhotos) {
    await photosStore.put(photo);
  }
  await tx.done;

  return { key: activeKey, data };
}

export { MAX_BACKUP_BYTES };
