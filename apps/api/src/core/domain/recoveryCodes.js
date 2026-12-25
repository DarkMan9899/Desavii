/**
 * Single-use codes a person types back: the recovery codes of two-factor
 * authentication and the setup code an operator issues for a first
 * enrollment.
 *
 * Each code carries 80 random bits (NIST SP 800-63B-4 asks for at least 64
 * for saved recovery codes). Because that is below 112 bits, the stored
 * form is a salted Argon2id hash rather than a fast one. A batch shares one
 * random salt, so checking a presented code costs one hash instead of one
 * per stored code. The parameters are fixed here because the raw hash does
 * not record them.
 *
 * Letters and digits that are easily confused (I, L, O, U) are left out;
 * case, spaces and dashes do not matter when a code is typed back.
 */

import { randomBytes, randomInt } from 'node:crypto';
import argon2 from 'argon2';

export const RECOVERY_CODE_COUNT = 10;

const ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 16;
const GROUP_LENGTH = 4;
const SALT_LENGTH_BYTES = 16;
const HASH_OPTIONS = Object.freeze({
  type: argon2.argon2id,
  memoryCost: 65536,
  timeCost: 3,
  parallelism: 4,
  hashLength: 32,
  raw: true,
});

function createCode() {
  const characters = Array.from(
    { length: CODE_LENGTH },
    () => ALPHABET[randomInt(ALPHABET.length)],
  ).join('');
  return characters.match(new RegExp(`.{${GROUP_LENGTH}}`, 'g')).join('-');
}

function normalizeRecoveryCode(code) {
  return code.toUpperCase().replace(/[\s-]/g, '');
}

/** @returns {Promise<string>} hex */
export async function hashRecoveryCode(code, salt) {
  const hash = await argon2.hash(normalizeRecoveryCode(code), {
    ...HASH_OPTIONS,
    salt,
  });
  return hash.toString('hex');
}

/** One code on its own, e.g. a setup code. @returns {Promise<{ code: string, salt: Buffer, hash: string }>} */
export async function createSaltedCode() {
  const salt = randomBytes(SALT_LENGTH_BYTES);
  const code = createCode();
  return { code, salt, hash: await hashRecoveryCode(code, salt) };
}

/** @returns {Promise<{ codes: string[], salt: Buffer, hashes: string[] }>} */
export async function createRecoveryCodeBatch() {
  const salt = randomBytes(SALT_LENGTH_BYTES);
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, createCode);
  const hashes = await Promise.all(
    codes.map((code) => hashRecoveryCode(code, salt)),
  );
  return { codes, salt, hashes };
}
