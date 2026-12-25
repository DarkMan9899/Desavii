/**
 * Authenticator-app codes (TOTP, RFC 6238) through the `otpauth` library.
 *
 * SHA-1, 6 digits and 30 seconds are what authenticator apps support
 * everywhere. A code is accepted for its own time step and the one before
 * it (RFC 6238 §5.2 allows at most one step for delay), never for a future
 * step, and never at or before the last accepted step — so each code works
 * once.
 */

import { Secret, TOTP } from 'otpauth';

const ISSUER = 'Desavii';
const SECRET_SIZE_BYTES = 20;
const ALLOWED_PREVIOUS_STEPS = 1;

export const TOTP_DIGITS = 6;
export const TOTP_PERIOD_SECONDS = 30;

function createTotp(secret, label = '') {
  return new TOTP({
    issuer: ISSUER,
    label,
    algorithm: 'SHA1',
    digits: TOTP_DIGITS,
    period: TOTP_PERIOD_SECONDS,
    secret: Secret.fromBase32(secret),
  });
}

/** @returns {string} a new random secret, base32 */
export function createTotpSecret() {
  return new Secret({ size: SECRET_SIZE_BYTES }).base32;
}

/** @returns {string} the `otpauth://` address an authenticator app scans */
export function buildTotpUri(secret, accountLabel) {
  return createTotp(secret, accountLabel).toString();
}

/**
 * @returns {number|null} the time step `code` belongs to, or `null` when it
 *   is wrong, too old, from the future or already used.
 */
export function matchTotpStep({
  secret,
  code,
  lastUsedStep = null,
  timestamp = Date.now(),
}) {
  const totp = createTotp(secret);
  const delta = totp.validate({
    token: code,
    timestamp,
    window: ALLOWED_PREVIOUS_STEPS,
    afterCounter: lastUsedStep,
  });
  if (delta === null || delta > 0) return null;
  return totp.counter({ timestamp }) + delta;
}
