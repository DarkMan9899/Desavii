/** Zod validators of the two-factor and session endpoints (Phase 1.8). */

import { z } from 'zod';
import { TOTP_DIGITS } from '../../../core/domain/totp.js';
import { PASSWORD_INPUT_MAX_LENGTH } from '../../../core/domain/passwordPolicy.js';

const passthrough = z.object({}).passthrough();
const CHALLENGE_TOKEN_MAX_LENGTH = 128;
const RECOVERY_CODE_MAX_LENGTH = 64;

const challengeToken = z.string().min(1).max(CHALLENGE_TOKEN_MAX_LENGTH);
// Authenticator apps show the code in two groups; the space is not part of it.
const code = z
  .string()
  .transform((value) => value.replace(/\s/g, ''))
  .pipe(z.string().regex(new RegExp(`^\\d{${TOTP_DIGITS}}$`)));
// A setup code from an operator has the same format.
const recoveryCode = z.string().trim().min(1).max(RECOVERY_CODE_MAX_LENGTH);

function bodySchema(body) {
  return z.object({ body, query: passthrough, params: passthrough });
}

const secondFactor = {
  code: code.optional(),
  recovery_code: recoveryCode.optional(),
};

function hasOneFactor(body) {
  return Boolean(body.code) !== Boolean(body.recovery_code);
}

const ONE_FACTOR = {
  message: 'Provide either a code or a recovery code.',
  path: ['code'],
};

export const verifyLoginSchema = bodySchema(
  z
    .object({ challenge_token: challengeToken, ...secondFactor })
    .refine(hasOneFactor, ONE_FACTOR),
);

export const startEnrollmentSchema = bodySchema(
  z.object({ challenge_token: challengeToken, setup_code: recoveryCode }),
);

export const confirmEnrollmentSchema = bodySchema(
  z.object({ challenge_token: challengeToken, code }),
);

const password = z.string().min(1).max(PASSWORD_INPUT_MAX_LENGTH);

// The second factor is needed only once one is on; the Service decides.
export const startSetupSchema = bodySchema(
  z.object({ password, ...secondFactor }),
);

export const reauthenticateSchema = bodySchema(
  z.object({ password, ...secondFactor }).refine(hasOneFactor, ONE_FACTOR),
);

export const sessionIdSchema = z.object({
  params: z.object({ id: z.string().uuid() }),
  query: passthrough,
  body: z.any(),
});
