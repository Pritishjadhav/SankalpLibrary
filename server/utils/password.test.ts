import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

describe('password utility', () => {
  it('hashes and verifies passwords cleanly', async () => {
    const hash = await hashPassword('Sankalp@2026');
    expect(await verifyPassword(hash, 'Sankalp@2026')).toBe(true);
    expect(await verifyPassword(hash, 'WrongPassword')).toBe(false);
  });

  it('verifies existing Argon2id PHC hashes without native addon', async () => {
    const argon2 = (await import('argon2')).default;
    const legacyHash = await argon2.hash('LegacyStudent#123', {
      type: argon2.argon2id,
      memoryCost: 4096,
      timeCost: 2,
      parallelism: 1,
    });
    expect(await verifyPassword(legacyHash, 'LegacyStudent#123')).toBe(true);
    expect(await verifyPassword(legacyHash, 'Wrong')).toBe(false);
  });

  it('verifies existing PBKDF2-SHA256 100k-iteration hashes via WebCrypto/Node', async () => {
    const crypto = await import('node:crypto');
    const salt = crypto.randomBytes(16);
    const derived = crypto.pbkdf2Sync('AdminPass#2027', salt, 100000, 32, 'sha256');
    const pbkdf2Hash = `$pbkdf2-sha256$100000$${salt.toString('base64').replace(/=+$/, '')}$${derived.toString('base64').replace(/=+$/, '')}`;

    expect(await verifyPassword(pbkdf2Hash, 'AdminPass#2027')).toBe(true);
    expect(await verifyPassword(pbkdf2Hash, 'WrongPass')).toBe(false);
  });
});
