/**
 * The refusals of the email-verification steps. An unknown, expired and
 * already used link share one answer: the next step is the same for all.
 */

import {
  AuthenticationError,
  NotFoundError,
  RateLimitError,
} from '../../../errors/AppError.js';

export function linkInvalid() {
  return new NotFoundError(
    'This link is no longer valid.',
    'VERIFICATION_LINK_INVALID',
  );
}

export function registrationOver() {
  return new NotFoundError(
    'This registration was completed or has expired.',
    'REGISTRATION_OVER',
  );
}

export function registrationPasswordIncorrect() {
  return new AuthenticationError(
    'This is not the password chosen at registration.',
    'REGISTRATION_PASSWORD_INCORRECT',
  );
}

export function emailLimitReached() {
  return new RateLimitError(
    'Too many emails were requested for this address. Try again later.',
    'EMAIL_LIMIT_REACHED',
  );
}
