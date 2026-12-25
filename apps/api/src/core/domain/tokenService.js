/**
 * JWT base utility (Domain-layer port + a default implementation).
 *
 * Implements BACKEND_ARCHITECTURE.md §12 (Authentication): stateless,
 * short-lived access tokens verified by signature/expiry alone (no
 * database round-trip); refresh tokens are handled separately (they are
 * persisted/rotated server-side — that lifecycle belongs to the `auth`
 * module's Service layer once implemented, not to this base utility).
 *
 * Sprint 1 scope: the signing/verification primitives only. No login,
 * registration, or refresh-rotation business logic is implemented here
 * — see BACKEND_ARCHITECTURE.md Part XI, Module 2 (Auth) for that.
 */

import jwt from 'jsonwebtoken';
import config from '../../config/index.js';
import { AuthenticationError } from '../../errors/AppError.js';

const MS_PER_SECOND = 1000;

/**
 * Signs a short-lived access token.
 * @param {object} payload - minimal claims only: user id, role ids,
 *   partner scope if applicable (BACKEND_ARCHITECTURE.md §12).
 */
export function signAccessToken(payload) {
  return jwt.sign(payload, config.jwt.accessSecret, {
    expiresIn: config.jwt.accessExpiry,
  });
}

/**
 * Signs a refresh token. The caller (the `auth` module's Service layer,
 * once implemented) is responsible for persisting a hashed reference to
 * this token server-side to support rotation and reuse detection
 * (API_SPECIFICATION.md §7).
 * @param {object} payload
 * @param {Date} expiresAt - the end of the session (`sessionLifetime.js`)
 */
export function signRefreshToken(payload, expiresAt) {
  const exp = Math.floor(expiresAt.getTime() / MS_PER_SECOND);
  return jwt.sign({ ...payload, exp }, config.jwt.refreshSecret);
}

/**
 * Verifies an access token's signature and expiry. Throws
 * AuthenticationError (never a raw jsonwebtoken error) on failure, so
 * callers only ever handle the platform's own Exception Hierarchy.
 */
export function verifyAccessToken(token) {
  try {
    return jwt.verify(token, config.jwt.accessSecret);
  } catch {
    throw new AuthenticationError(
      'The access token is invalid or has expired.',
    );
  }
}

export function verifyRefreshToken(token) {
  try {
    return jwt.verify(token, config.jwt.refreshSecret);
  } catch {
    throw new AuthenticationError(
      'The refresh token is invalid or has expired.',
      'INVALID_REFRESH_TOKEN',
    );
  }
}

/**
 * Decodes a token's payload WITHOUT verifying its signature — used only
 * to read a claim (e.g. `exp`) off a token this process just signed
 * itself, never to trust an externally-supplied token's contents.
 * Callers that need to trust the payload must use `verifyAccessToken`/
 * `verifyRefreshToken` instead (`sessionCookies.js` uses this to let the
 * cookie end together with the token it holds).
 */
export function decodeToken(token) {
  return jwt.decode(token);
}

export default {
  signAccessToken,
  signRefreshToken,
  verifyAccessToken,
  verifyRefreshToken,
  decodeToken,
};
