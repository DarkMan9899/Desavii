/**
 * TwoFactorSetupCodeService — who may add the FIRST authenticator of an
 * account that must have one (Phase 1.8 closure).
 *
 * A password can be stolen or guessed. If it were enough to enroll, whoever
 * signed in first would own the mandatory second factor. So the enrollment
 * step at sign-in also asks for a one-time code that only a server operator
 * can issue (`auth:issue-setup-code`, or `auth:reset-two-factor` after a
 * loss) and hands to the person over a channel they already trust.
 *
 * The code is stored only as a salted Argon2id hash, belongs to one
 * account, expires after a day and works for one enrollment. Issuing a new
 * one cancels the earlier code and every sign-in step begun with it.
 */

import { timingSafeEqual } from 'node:crypto';
import {
  createSaltedCode,
  hashRecoveryCode,
} from '../../../core/domain/recoveryCodes.js';
import { isTwoFactorMandatory } from '../../../core/domain/twoFactorPolicy.js';

const EXPIRY_HOURS = 24;
const MS_PER_HOUR = 3_600_000;

export class TwoFactorSetupCodeService {
  #setupCodeRepository;

  #twoFactorRepository;

  #challengeService;

  #auditLogger;

  constructor({
    setupCodeRepository,
    twoFactorRepository,
    challengeService,
    auditLogger,
  }) {
    this.#setupCodeRepository = setupCodeRepository;
    this.#twoFactorRepository = twoFactorRepository;
    this.#challengeService = challengeService;
    this.#auditLogger = auditLogger;
  }

  /**
   * Reachable only from the server commands — no route calls it.
   * @returns {Promise<{ code: string, expiresAt: Date }>} the code, shown only once
   */
  async issueByOperator({ userId, roleCodes }, connection) {
    if (!isTwoFactorMandatory(roleCodes)) {
      throw new Error(
        'No role of this account requires two-factor authentication, so it needs no setup code.',
      );
    }
    if (await this.#twoFactorRepository.findByUserId(userId, connection)) {
      throw new Error(
        'This account already has an authenticator. To replace a lost or untrusted one, use auth:reset-two-factor.',
      );
    }
    const { code, salt, hash } = await createSaltedCode();
    const createdAt = new Date();
    const expiresAt = new Date(
      createdAt.getTime() + EXPIRY_HOURS * MS_PER_HOUR,
    );
    await this.#challengeService.cancelAllForUser(userId, {}, connection);
    await this.#setupCodeRepository.replace(
      { userId, salt, hash, expiresAt, createdAt },
      connection,
    );
    await this.#auditLogger.record(
      {
        actorId: null,
        action: 'auth.two_factor_setup_code_issued',
        targetType: 'user',
        targetId: userId,
        afterSnapshot: { expiresAt },
      },
      connection,
    );
    return { code, expiresAt };
  }

  /** @returns {Promise<boolean>} whether `code` is this account's live setup code */
  async matches(userId, code, connection) {
    const stored = await this.#setupCodeRepository.findByUserId(
      userId,
      connection,
    );
    if (!stored || stored.expiresAt.getTime() <= Date.now()) return false;
    return timingSafeEqual(
      Buffer.from(await hashRecoveryCode(code, stored.salt)),
      Buffer.from(stored.hash),
    );
  }

  /** @returns {Promise<boolean>} whether a code was still there to use up */
  async consume(userId, connection) {
    return this.#setupCodeRepository.delete(userId, connection);
  }
}

export default TwoFactorSetupCodeService;
