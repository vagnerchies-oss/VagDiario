import { describe, expect, it } from 'vitest';
import {
  createVerifier,
  decryptJson,
  deriveKey,
  encryptJson,
  generateSalt,
  verifyPasswordKey,
} from '../crypto';

describe('crypto', () => {
  it('derives key, encrypts and decrypts JSON payload', async () => {
    const salt = generateSalt();
    const key = await deriveKey('minha-senha-123', salt, 10_000);
    const payload = { text: 'Almoço no Outback', count: 3 };

    const envelope = await encryptJson(key, payload);
    expect(envelope.v).toBe(1);
    expect(envelope.ciphertext).not.toContain('Outback');

    const decrypted = await decryptJson<typeof payload>(key, envelope);
    expect(decrypted).toEqual(payload);
  });

  it('verifies correct password and rejects wrong password', async () => {
    const salt = generateSalt();
    const rightKey = await deriveKey('senha-correta', salt, 10_000);
    const wrongKey = await deriveKey('senha-errada', salt, 10_000);

    const verifier = await createVerifier(rightKey);
    expect(await verifyPasswordKey(rightKey, verifier)).toBe(true);
    expect(await verifyPasswordKey(wrongKey, verifier)).toBe(false);
  });
});
