/**
 * Registration field rules — the client-side mirror of the API's
 * `registerSchema` (`apps/api/src/modules/auth/validators/authValidators.js`,
 * FRONTEND_ARCHITECTURE.md §15.2: never looser or stricter). The API trims
 * every text field before validating it, so the rules here judge the
 * trimmed value too, and `toRegistrationRequest` sends it trimmed — a
 * mobile keyboard's trailing space after an autocompleted address is not
 * an error. The password is sent exactly as typed.
 */

import { buildNewPasswordRules } from '../../schemas/passwordPolicy.js';

export const REGISTER_FIELDS = [
  'firstName',
  'lastName',
  'email',
  'phone',
  'password',
];

// `registerSchema`: names 1..100, phone 3..30, email at most 255 (the
// `users.email` column) — the same bounds the API enforces.
const NAME_MAX_LENGTH = 100;
const EMAIL_MAX_LENGTH = 255;
const PHONE_MIN_LENGTH = 3;
const PHONE_MAX_LENGTH = 30;

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function trimmed(value) {
  return typeof value === 'string' ? value.trim() : '';
}

function nameRules(t, requiredKey) {
  return {
    validate: (value) => {
      const name = trimmed(value);
      if (name === '') return t(requiredKey);
      if (name.length > NAME_MAX_LENGTH) {
        return t('apiErrors.issues.tooLong', { maximum: NAME_MAX_LENGTH });
      }
      return true;
    },
  };
}

export function buildRegisterFieldRules(t) {
  return {
    firstName: nameRules(t, 'auth.validation.firstNameRequired'),
    lastName: nameRules(t, 'auth.validation.lastNameRequired'),
    email: {
      validate: (value) => {
        const email = trimmed(value);
        if (email === '') return t('auth.validation.emailRequired');
        if (email.length > EMAIL_MAX_LENGTH) {
          return t('apiErrors.issues.tooLong', { maximum: EMAIL_MAX_LENGTH });
        }
        return EMAIL_PATTERN.test(email) || t('auth.validation.emailInvalid');
      },
    },
    phone: {
      validate: (value) => {
        const phone = trimmed(value);
        if (phone === '') return true;
        if (phone.length < PHONE_MIN_LENGTH) {
          return t('apiErrors.issues.tooShort', { minimum: PHONE_MIN_LENGTH });
        }
        if (phone.length > PHONE_MAX_LENGTH) {
          return t('apiErrors.issues.tooLong', { maximum: PHONE_MAX_LENGTH });
        }
        return true;
      },
    },
    password: buildNewPasswordRules(t),
  };
}

/** The request body: trimmed text fields, an empty phone left out. */
export function toRegistrationRequest({
  firstName,
  lastName,
  email,
  phone,
  password,
}) {
  const request = {
    firstName: trimmed(firstName),
    lastName: trimmed(lastName),
    email: trimmed(email),
    password,
  };
  const trimmedPhone = trimmed(phone);
  if (trimmedPhone !== '') request.phone = trimmedPhone;
  return request;
}
