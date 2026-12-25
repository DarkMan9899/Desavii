/**
 * The refusals a second-factor step can give, in one place so sign-in and
 * settings answer alike. A wrong, expired and already used code share one
 * answer: telling them apart would only help someone guessing.
 */

import {
  AuthenticationError,
  ConflictError,
  LockedError,
} from '../../../errors/AppError.js';
import { FACTOR_RESULT } from './twoFactorVerifier.js';

export function challengeExpired() {
  return new AuthenticationError(
    'This step has expired. Start again with your password.',
    'TWO_FACTOR_CHALLENGE_EXPIRED',
  );
}

export function attemptsExceeded() {
  return new AuthenticationError(
    'Too many incorrect codes. Start again with your password.',
    'TWO_FACTOR_ATTEMPTS_EXCEEDED',
  );
}

export function codeInvalid() {
  return new AuthenticationError(
    'That code is not correct or was already used.',
    'TWO_FACTOR_CODE_INVALID',
  );
}

export function setupCodeInvalid() {
  return new AuthenticationError(
    'That setup code is not correct, was already used or has expired.',
    'TWO_FACTOR_SETUP_CODE_INVALID',
  );
}

export function alreadyEnabled() {
  return new ConflictError(
    'Two-factor authentication is already on for this account.',
    'TWO_FACTOR_ALREADY_ENABLED',
  );
}

export function notEnabled() {
  return new ConflictError(
    'Two-factor authentication is not on for this account.',
    'TWO_FACTOR_NOT_ENABLED',
  );
}

function locked() {
  return new LockedError(
    'Too many incorrect codes. Use a recovery code or try again later.',
    'TWO_FACTOR_LOCKED',
  );
}

/** @param {string} result - a `FACTOR_RESULT` other than ACCEPTED */
export function toFactorError(result) {
  if (result === FACTOR_RESULT.LOCKED) return locked();
  if (result === FACTOR_RESULT.NOT_ENABLED) return notEnabled();
  return codeInvalid();
}
