/**
 * Validation of a password someone is choosing (registration, reset,
 * change) — one rule for every endpoint (TD-052).
 *
 * The length is a payload rule, checked by `newPasswordSchema` in each
 * route's Zod schema. The blocklist also needs the account's own name and
 * address, so the Service calls `assertPasswordNotBlocklisted` once it knows
 * them; both report through the same `VALIDATION_FAILED` field details.
 */

import { z } from 'zod';
import {
  PASSWORD_ISSUE,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  findPasswordLengthIssue,
  isBlocklistedPassword,
} from '../core/domain/passwordPolicy.js';
import { isCommonPassword } from '../infrastructure/security/commonPasswords.js';
import { ValidationError } from '../errors/AppError.js';

const LENGTH_BOUNDS = {
  [PASSWORD_ISSUE.TOO_SHORT]: { minimum: PASSWORD_MIN_LENGTH },
  [PASSWORD_ISSUE.TOO_LONG]: { maximum: PASSWORD_MAX_LENGTH },
};

export const newPasswordSchema = z.string().superRefine((password, ctx) => {
  const issue = findPasswordLengthIssue(password);
  if (!issue) return;
  ctx.addIssue({
    code: 'custom',
    message: `Use ${PASSWORD_MIN_LENGTH} to ${PASSWORD_MAX_LENGTH} characters.`,
    params: { issue, type: 'string', ...LENGTH_BOUNDS[issue] },
  });
});

/**
 * @param {string} password
 * @param {object} context - the account's own `{ email, firstName, lastName }`
 * @param {string} field - request path of the password, e.g. `body.newPassword`
 */
export function assertPasswordNotBlocklisted(password, context, field) {
  if (!isBlocklistedPassword(password, context, isCommonPassword)) return;
  throw new ValidationError(
    'This password is too common or too easy to guess. Choose a different one.',
    [{ field, issue: PASSWORD_ISSUE.TOO_COMMON }],
  );
}
