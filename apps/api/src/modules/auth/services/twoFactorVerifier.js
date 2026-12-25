/**
 * TwoFactorVerifier — judges a presented second factor (an authenticator
 * code or a recovery code) and turns the second factor on.
 *
 * Runs inside the caller's transaction and answers with a result instead
 * of throwing, so a wrong code is counted (committed) even though the
 * request as a whole is refused.
 *
 * Guessing is limited per account, whichever challenge or session the
 * attempts come from: after every 10 consecutive wrong codes the
 * authenticator is locked, 15 minutes at first and doubling up to a day,
 * and after 100 it stays locked (NIST SP 800-63B-4 §3.2.2). A recovery code
 * still works while it is locked and clears the lock: with 80 random bits
 * it cannot be guessed, and it keeps the owner from being locked out by
 * someone else's attempts.
 */

import { matchTotpStep } from '../../../core/domain/totp.js';
import {
  createRecoveryCodeBatch,
  hashRecoveryCode,
} from '../../../core/domain/recoveryCodes.js';
import {
  decryptTwoFactorSecret,
  encryptTwoFactorSecret,
} from '../../../infrastructure/security/twoFactorSecretCipher.js';

const FAILURES_PER_LOCK = 10;
const MAX_CONSECUTIVE_FAILURES = 100;
const FIRST_LOCK_MINUTES = 15;
const LONGEST_LOCK_MINUTES = 24 * 60;
const MS_PER_MINUTE = 60_000;
const LOCKED_INDEFINITELY = new Date('9999-01-01T00:00:00Z');

export const FACTOR_RESULT = Object.freeze({
  ACCEPTED: 'ACCEPTED',
  WRONG_CODE: 'WRONG_CODE',
  LOCKED: 'LOCKED',
  NOT_ENABLED: 'NOT_ENABLED',
});

export function resolveLockedUntil(failedAttempts, now) {
  if (failedAttempts >= MAX_CONSECUTIVE_FAILURES) return LOCKED_INDEFINITELY;
  if (failedAttempts % FAILURES_PER_LOCK !== 0) return null;
  const minutes = Math.min(
    FIRST_LOCK_MINUTES * 2 ** (failedAttempts / FAILURES_PER_LOCK - 1),
    LONGEST_LOCK_MINUTES,
  );
  return new Date(now.getTime() + minutes * MS_PER_MINUTE);
}

export class TwoFactorVerifier {
  #twoFactorRepository;

  constructor({ twoFactorRepository }) {
    this.#twoFactorRepository = twoFactorRepository;
  }

  /**
   * @param {number} userId
   * @param {{ code?: string, recoveryCode?: string }} presented
   * @param {object} connection - the caller's open transaction
   * @returns {Promise<string>} a `FACTOR_RESULT`
   */
  async verify(userId, { code, recoveryCode }, connection) {
    const factor = await this.#twoFactorRepository.lockByUserId(
      userId,
      connection,
    );
    if (!factor) return FACTOR_RESULT.NOT_ENABLED;
    if (recoveryCode) {
      return this.#verifyRecoveryCode(factor, recoveryCode, connection);
    }
    return this.#verifyAuthenticatorCode(factor, code ?? '', connection);
  }

  async #verifyAuthenticatorCode(factor, code, connection) {
    const now = new Date();
    if (factor.lockedUntil && factor.lockedUntil > now) {
      return FACTOR_RESULT.LOCKED;
    }
    const step = matchTotpStep({
      secret: decryptTwoFactorSecret(factor.secretEncrypted, factor.userId),
      code,
      lastUsedStep: factor.lastUsedStep,
      timestamp: now.getTime(),
    });
    if (step === null) {
      const failedAttempts = factor.failedAttempts + 1;
      const lockedUntil = resolveLockedUntil(failedAttempts, now);
      await this.#twoFactorRepository.recordFailure(
        factor.userId,
        { failedAttempts, lockedUntil },
        connection,
      );
      return FACTOR_RESULT.WRONG_CODE;
    }
    await this.#twoFactorRepository.recordAcceptedStep(
      factor.userId,
      step,
      connection,
    );
    return FACTOR_RESULT.ACCEPTED;
  }

  async #verifyRecoveryCode(factor, recoveryCode, connection) {
    const codeHash = await hashRecoveryCode(recoveryCode, factor.recoverySalt);
    const wasUnused = await this.#twoFactorRepository.consumeRecoveryCode(
      factor.userId,
      { codeHash, usedAt: new Date() },
      connection,
    );
    if (!wasUnused) return FACTOR_RESULT.WRONG_CODE;
    await this.#twoFactorRepository.clearFailures(factor.userId, connection);
    return FACTOR_RESULT.ACCEPTED;
  }

  /**
   * Turns two-factor authentication on with a secret whose first code was
   * just accepted (`step`, which therefore cannot be used again).
   * @returns {Promise<string[]>} the new recovery codes, shown only once
   * @throws ConflictError when the account already has a second factor
   */
  async activate({ userId, secret, step }, connection) {
    const { codes, salt, hashes } = await createRecoveryCodeBatch();
    const now = new Date();
    await this.#twoFactorRepository.create(
      {
        userId,
        secretEncrypted: encryptTwoFactorSecret(secret, userId),
        recoverySalt: salt,
        lastUsedStep: step,
        enabledAt: now,
      },
      connection,
    );
    await this.#twoFactorRepository.replaceRecoveryCodes(
      userId,
      { salt, hashes, createdAt: now },
      connection,
    );
    return codes;
  }

  /** @returns {Promise<string[]>} a new batch; the earlier codes stop working */
  async regenerateRecoveryCodes(userId, connection) {
    const { codes, salt, hashes } = await createRecoveryCodeBatch();
    await this.#twoFactorRepository.replaceRecoveryCodes(
      userId,
      { salt, hashes, createdAt: new Date() },
      connection,
    );
    return codes;
  }
}

export default TwoFactorVerifier;
