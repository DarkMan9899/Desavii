/**
 * Encrypts authenticator secrets at rest with TWO_FACTOR_ENCRYPTION_KEY.
 * The owner's user id is bound into the envelope, so a secret copied onto
 * another account's row cannot be decrypted there.
 */

import config from '../../config/index.js';
import { sealEnvelope, openEnvelope } from './encryptedEnvelope.js';

function ownerOf(userId) {
  return `two-factor:${userId}`;
}

export function encryptTwoFactorSecret(secret, userId) {
  return sealEnvelope(
    secret,
    config.security.twoFactorEncryptionKey,
    ownerOf(userId),
  );
}

export function decryptTwoFactorSecret(stored, userId) {
  return openEnvelope(
    JSON.parse(stored),
    config.security.twoFactorEncryptionKey,
    ownerOf(userId),
  );
}
