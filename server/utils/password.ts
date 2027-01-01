import crypto from 'node:crypto';
import { argon2id } from '@noble/hashes/argon2.js';

const PBKDF2_PREFIX = '$pbkdf2-sha256$';
const PBKDF2_ITERATIONS = 100_000;

function isWorkersRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    navigator.userAgent === 'Cloudflare-Workers'
  );
}

function decodeBase64(b64: string): Uint8Array {
  return new Uint8Array(Buffer.from(b64, 'base64'));
}

function encodeBase64NoPad(bytes: Uint8Array): string {
  return Buffer.from(bytes).toString('base64').replace(/=+$/, '');
}

function verifyArgon2idPhc(storedHash: string, password: string): boolean {
  // Format: $argon2id$v=19$m=65536,t=3,p=4$<salt_b64>$<hash_b64>
  const parts = storedHash.split('$');
  if (parts.length !== 6 || parts[1] !== 'argon2id') return false;

  const paramPairs = parts[3].split(',');
  const params: Record<string, number> = {};
  for (const pair of paramPairs) {
    const [k, v] = pair.split('=');
    if (k && v) params[k] = Number(v);
  }

  const m = params.m;
  const t = params.t;
  const p = params.p;
  if (!m || !t || !p) return false;

  const salt = decodeBase64(parts[4]);
  const expected = decodeBase64(parts[5]);
  const actual = argon2id(new TextEncoder().encode(password), salt, {
    m,
    t,
    p,
    dkLen: expected.length,
  });

  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

async function derivePbkdf2Sha256(
  password: string,
  salt: Uint8Array,
  iterations: number,
  keyLengthBytes: number,
): Promise<Uint8Array> {
  if (globalThis.crypto?.subtle) {
    const keyMaterial = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const saltBuffer = new Uint8Array(salt).buffer;
    const bits = await globalThis.crypto.subtle.deriveBits(
      {
        name: 'PBKDF2',
        salt: saltBuffer,
        iterations,
        hash: 'SHA-256',
      },
      keyMaterial,
      keyLengthBytes * 8,
    );
    return new Uint8Array(bits);
  }

  const derived = await new Promise<Buffer>((resolve, reject) => {
    crypto.pbkdf2(
      password,
      salt,
      iterations,
      keyLengthBytes,
      'sha256',
      (err, key) => {
        if (err) reject(err);
        else resolve(key);
      },
    );
  });
  return new Uint8Array(derived);
}

async function hashPbkdf2(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  if (globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(salt);
  } else {
    salt.set(crypto.randomBytes(16));
  }
  const derived = await derivePbkdf2Sha256(
    password,
    salt,
    PBKDF2_ITERATIONS,
    32,
  );
  return `${PBKDF2_PREFIX}${PBKDF2_ITERATIONS}$${encodeBase64NoPad(salt)}$${encodeBase64NoPad(derived)}`;
}

async function verifyPbkdf2(
  storedHash: string,
  password: string,
): Promise<boolean> {
  const parts = storedHash.slice(PBKDF2_PREFIX.length).split('$');
  if (parts.length !== 3) return false;
  const iterations = Number(parts[0]);
  if (!Number.isFinite(iterations) || iterations <= 0) return false;
  const salt = decodeBase64(parts[1]);
  const expected = decodeBase64(parts[2]);

  const actual = await derivePbkdf2Sha256(
    password,
    salt,
    iterations,
    expected.length,
  );
  if (actual.length !== expected.length) return false;
  return crypto.timingSafeEqual(actual, expected);
}

/**
 * Hash a password using native Argon2id on Node.js or WebCrypto-friendly
 * PBKDF2-SHA256 on Cloudflare Workers (respecting Workers CPU limits).
 */
export async function hashPassword(password: string): Promise<string> {
  if (!isWorkersRuntime()) {
    try {
      const argon2 = (await import('argon2')).default;
      return await argon2.hash(password, { type: argon2.argon2id });
    } catch {
      // Fall back to PBKDF2-SHA256 when native argon2 addon is unavailable
    }
  }
  return hashPbkdf2(password);
}

/**
 * Verify a password against either existing Argon2id PHC hashes (preserving
 * all existing Student & Admin accounts) or PBKDF2-SHA256 hashes.
 */
export async function verifyPassword(
  storedHash: string,
  password: string,
): Promise<boolean> {
  if (storedHash.startsWith(PBKDF2_PREFIX)) {
    return verifyPbkdf2(storedHash, password);
  }
  if (!isWorkersRuntime()) {
    try {
      const argon2 = (await import('argon2')).default;
      return await argon2.verify(storedHash, password);
    } catch {
      // Fall back to pure-JS Argon2id verification
    }
  }
  if (storedHash.startsWith('$argon2id$')) {
    return verifyArgon2idPhc(storedHash, password);
  }
  return false;
}
