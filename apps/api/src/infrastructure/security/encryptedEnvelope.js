/**
 * AES-256-GCM envelope shared by every value this API encrypts at rest
 * (connector credentials, two-factor secrets).
 *
 * The key is derived with SHA-256 from a configured secret of any length.
 * The result is a JSON envelope (`{v, iv, tag, data}`). `associatedData`
 * ties a value to its owner: decrypting it for anyone else fails.
 */

import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from 'node:crypto';

const ALGORITHM = 'aes-256-gcm';
const IV_LENGTH_BYTES = 12; // GCM's recommended/standard nonce length
const ENVELOPE_VERSION = 1;

function deriveKey(secret) {
  return createHash('sha256').update(secret).digest();
}

/** @returns {string} JSON-serialized envelope */
export function sealEnvelope(plaintext, secret, associatedData = null) {
  const iv = randomBytes(IV_LENGTH_BYTES);
  const cipher = createCipheriv(ALGORITHM, deriveKey(secret), iv);
  if (associatedData !== null) cipher.setAAD(Buffer.from(associatedData));
  const encrypted = Buffer.concat([
    cipher.update(Buffer.from(plaintext, 'utf8')),
    cipher.final(),
  ]);
  return JSON.stringify({
    v: ENVELOPE_VERSION,
    iv: iv.toString('base64'),
    tag: cipher.getAuthTag().toString('base64'),
    data: encrypted.toString('base64'),
  });
}

export function isEnvelope(parsed) {
  return (
    Boolean(parsed) &&
    typeof parsed === 'object' &&
    parsed.v === ENVELOPE_VERSION &&
    typeof parsed.iv === 'string' &&
    typeof parsed.tag === 'string' &&
    typeof parsed.data === 'string'
  );
}

/** @param {object} envelope - a parsed envelope @returns {string} */
export function openEnvelope(envelope, secret, associatedData = null) {
  const decipher = createDecipheriv(
    ALGORITHM,
    deriveKey(secret),
    Buffer.from(envelope.iv, 'base64'),
  );
  if (associatedData !== null) decipher.setAAD(Buffer.from(associatedData));
  decipher.setAuthTag(Buffer.from(envelope.tag, 'base64'));
  return Buffer.concat([
    decipher.update(Buffer.from(envelope.data, 'base64')),
    decipher.final(),
  ]).toString('utf8');
}
