/**
 * Random single-use tokens (email links, sign-in steps). The raw token goes
 * to the person once; only its hash is stored. With 256 random bits a fast
 * hash is enough — there is nothing to guess.
 */

import { createHash, randomBytes } from 'node:crypto';

const TOKEN_SIZE_BYTES = 32;

export function hashSecretToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** @returns {{ token: string, tokenHash: string }} */
export function createSecretToken() {
  const token = randomBytes(TOKEN_SIZE_BYTES).toString('base64url');
  return { token, tokenHash: hashSecretToken(token) };
}
