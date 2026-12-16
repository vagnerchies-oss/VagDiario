import { openDB, type IDBPDatabase } from 'idb';
import type { EncryptedEnvelope, VaultData, VaultMeta } from '../types/diary';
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
const DB_VERSION = 1;
const META_STORE = 'meta';
const VAULT_STORE = 'vault';
const VAULT_RECORD_ID = 'main';

interface VagDiarioDB {
  meta: {
    key: string;
    value: VaultMeta;
  };
  vault: {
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
  const verifier = await createVerifier(key);

  const meta: VaultMeta = {
    id: 'meta',
    salt: encodeSalt(salt),
    iterations: PBKDF2_ITERATIONS,
    verifier,
  };

  const data = createEmptyVaultData();
  const envelope = await encryptJson(key, data);

  await db.put(META_STORE, meta);
  await db.put(VAULT_STORE, { id: VAULT_RECORD_ID, envelope });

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
  const valid = await verifyPasswordKey(key, meta.verifier);
  if (!valid) return null;

  const record = await db.get(VAULT_STORE, VAULT_RECORD_ID);
  if (!record) {
    return { key, data: createEmptyVaultData() };
  }

  const data = await decryptJson<VaultData>(key, record.envelope);
  return { key, data };
}

export async function saveVault(key: CryptoKey, data: VaultData): Promise<void> {
  const db = await getDb();
  const updated: VaultData = {
    ...data,
    updatedAt: new Date().toISOString(),
  };
  const envelope = await encryptJson(key, updated);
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
  const valid = await verifyPasswordKey(oldKey, meta.verifier);
  if (!valid) return null;

  const newSalt = generateSalt();
  const newKey = await deriveKey(newPassword, newSalt, PBKDF2_ITERATIONS);
  const newVerifier = await createVerifier(newKey);
  const newMeta: VaultMeta = {
    id: 'meta',
    salt: encodeSalt(newSalt),
    iterations: PBKDF2_ITERATIONS,
    verifier: newVerifier,
  };

  const envelope = await encryptJson(newKey, {
    ...currentData,
    updatedAt: new Date().toISOString(),
  });

  await db.put(META_STORE, newMeta);
  await db.put(VAULT_STORE, { id: VAULT_RECORD_ID, envelope });

  return newKey;
}

export interface EncryptedBackupFile {
  format: 'vagdiario-backup';
  version: 1;
  exportedAt: string;
  meta: VaultMeta;
  payload: EncryptedEnvelope;
}

export async function exportEncryptedBackup(): Promise<string> {
  const db = await getDb();
  const meta = await db.get(META_STORE, 'meta');
  const record = await db.get(VAULT_STORE, VAULT_RECORD_ID);

  if (!meta || !record) {
    throw new Error('Cofre local não encontrado.');
  }

  const backup: EncryptedBackupFile = {
    format: 'vagdiario-backup',
    version: 1,
    exportedAt: new Date().toISOString(),
    meta,
    payload: record.envelope,
  };

  return JSON.stringify(backup, null, 2);
}

export async function importEncryptedBackup(
  backupJson: string,
  password: string,
): Promise<{ key: CryptoKey; data: VaultData }> {
  const parsed = JSON.parse(backupJson) as EncryptedBackupFile;
  if (parsed?.format !== 'vagdiario-backup' || parsed?.version !== 1 || !parsed.meta || !parsed.payload) {
    throw new Error('Arquivo de backup inválido.');
  }

  const salt = decodeSalt(parsed.meta.salt);
  const key = await deriveKey(password, salt, parsed.meta.iterations);
  const valid = await verifyPasswordKey(key, parsed.meta.verifier);
  if (!valid) {
    throw new Error('Senha incorreta para este arquivo de backup.');
  }

  const data = await decryptJson<VaultData>(key, parsed.payload);

  const db = await getDb();
  await db.put(META_STORE, { ...parsed.meta, id: 'meta' });
  await db.put(VAULT_STORE, { id: VAULT_RECORD_ID, envelope: parsed.payload });

  return { key, data };
}
