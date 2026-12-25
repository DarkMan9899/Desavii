/**
 * Password policy for new and changed passwords (TD-052, D27).
 *
 * Follows NIST SP 800-63B-4 §3.1.1.2: length instead of composition rules,
 * any Unicode character, no truncation, and a blocklist of common, leaked
 * and context-specific passwords. Existing password hashes are not affected:
 * nothing here runs at sign-in.
 *
 * Length is counted in Unicode code points after NFC normalization — the
 * same form `passwordHasher.js` hashes. The upper bound is twice the
 * 64 characters NIST requires verifiers to accept: room for any passphrase,
 * while a request cannot make the server normalize and hash megabytes.
 *
 * The web app mirrors the length rule only
 * (`apps/web/src/modules/auth/schemas/passwordPolicy.js`); the blocklist
 * answers with an issue code the form translates.
 */

export const PASSWORD_MIN_LENGTH = 15;
export const PASSWORD_MAX_LENGTH = 128;

/**
 * Upper bound for a password presented to be checked. Well above the limit
 * for new passwords, so one chosen before that limit still works; it only
 * stops oversized input from being hashed.
 */
export const PASSWORD_INPUT_MAX_LENGTH = 1024;

export const PASSWORD_ISSUE = Object.freeze({
  TOO_SHORT: 'too_small',
  TOO_LONG: 'too_big',
  TOO_COMMON: 'password_too_common',
});

const SERVICE_WORDS = ['desavii', 'travelhub'];
const MIN_CONTEXT_WORD_LENGTH = 3;
// "abcabcabcabcabc": a short unit repeated to reach the length.
const REPEATED_UNIT = /^(.{1,5})\1+.{0,4}$/su;
const SEQUENCES = [
  'abcdefghijklmnopqrstuvwxyz',
  '01234567890123456789012345678901234567890',
  'qwertyuiopasdfghjklzxcvbnm',
].flatMap((sequence) => [sequence, [...sequence].reverse().join('')]);

export function normalizePassword(password) {
  return password.normalize('NFC');
}

export function countPasswordCharacters(password) {
  return [...normalizePassword(password)].length;
}

/** @returns {string|null} a `PASSWORD_ISSUE` length code, or `null`. */
export function findPasswordLengthIssue(password) {
  const length = countPasswordCharacters(password);
  if (length < PASSWORD_MIN_LENGTH) return PASSWORD_ISSUE.TOO_SHORT;
  if (length > PASSWORD_MAX_LENGTH) return PASSWORD_ISSUE.TOO_LONG;
  return null;
}

/** Only letters and digits, so "Ani-Sargsyan 2026!" compares as "anisargsyan2026". */
function toComparable(text) {
  return text.replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

function toContextWords({ email = '', firstName = '', lastName = '' }) {
  const [localPart] = email.split('@');
  return [...SERVICE_WORDS, email, localPart, firstName, lastName]
    .map((word) => toComparable(normalizePassword(word).toLowerCase()))
    .filter((word) => [...word].length >= MIN_CONTEXT_WORD_LENGTH);
}

/** True when nothing but the person's own details, service name and digits is left. */
function isOnlyContext(password, context) {
  const comparable = toComparable(password);
  const remainder = toContextWords(context)
    .sort((a, b) => b.length - a.length)
    .reduce((rest, word) => rest.split(word).join(''), comparable);
  return remainder !== comparable && /^\p{N}*$/u.test(remainder);
}

/**
 * @param {string} password
 * @param {object} context - the account's own `{ email, firstName, lastName }`
 * @param {(normalizedPassword: string) => boolean} isCommonPassword
 */
export function isBlocklistedPassword(password, context, isCommonPassword) {
  const candidate = normalizePassword(password).toLowerCase();
  return (
    isCommonPassword(candidate) ||
    REPEATED_UNIT.test(candidate) ||
    SEQUENCES.some((sequence) => sequence.includes(candidate)) ||
    isOnlyContext(candidate, context)
  );
}
