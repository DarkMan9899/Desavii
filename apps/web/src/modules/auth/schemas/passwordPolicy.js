/**
 * The rule for a new or changed password, shared by registration, reset and
 * change (TD-052). Length only, counted the way the API counts it
 * (`apps/api/src/core/domain/passwordPolicy.js`): Unicode characters after
 * NFC normalization, never trimmed. The packages share no import path, so
 * the two numbers are restated here and must change together.
 *
 * The API also refuses common and easily guessed passwords. That list stays
 * on the server; its answer is shown on the same field
 * (`apiErrors.issues.passwordTooCommon`).
 */

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

export function isPasswordLengthValid(password) {
  const { length } = [...password.normalize('NFC')];
  return length >= PASSWORD_MIN_LENGTH && length <= PASSWORD_MAX_LENGTH;
}

/** The rule in words — the field's hint and its length error. */
export function describePasswordRule(t) {
  return t('auth.validation.passwordRule', {
    minimum: PASSWORD_MIN_LENGTH,
    maximum: PASSWORD_MAX_LENGTH,
  });
}

/** React Hook Form rules for a field that sets a password. */
export function buildNewPasswordRules(t) {
  return {
    required: t('auth.validation.passwordRequired'),
    validate: (value) =>
      isPasswordLengthValid(value) || describePasswordRule(t),
  };
}
