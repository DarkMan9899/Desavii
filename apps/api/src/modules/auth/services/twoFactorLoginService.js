/**
 * TwoFactorLoginService — the second half of a sign-in (Phase 1.8, D07).
 *
 * After a correct password, `begin` decides from the account's roles and
 * state whether a session may be opened at once or a second factor comes
 * first. An account that must use two-factor authentication but has not set
 * it up receives an enrollment challenge: with a setup code from a server
 * operator (`TwoFactorSetupCodeService`) it can create its authenticator,
 * and nothing else. The password alone never reveals an enrollment secret.
 *
 * Nothing here opens a session — `AuthenticationService` does, with the
 * user id these methods return.
 */

import { ConflictError } from '../../../errors/AppError.js';
import {
  buildTotpUri,
  createTotpSecret,
  matchTotpStep,
} from '../../../core/domain/totp.js';
import { ACCOUNT_SECURITY_CHANGE } from '../../../core/domain/accountSecurityChange.js';
import { isTwoFactorMandatory } from '../../../core/domain/twoFactorPolicy.js';
import {
  decryptTwoFactorSecret,
  encryptTwoFactorSecret,
} from '../../../infrastructure/security/twoFactorSecretCipher.js';
import { FACTOR_RESULT } from './twoFactorVerifier.js';
import { CHALLENGE_PURPOSE } from './twoFactorChallengeService.js';
import {
  alreadyEnabled,
  challengeExpired,
  codeInvalid,
  setupCodeInvalid,
  toFactorError,
} from './twoFactorErrors.js';

export const SIGN_IN_STEP = Object.freeze({
  VERIFICATION: 'TWO_FACTOR_VERIFICATION',
  ENROLLMENT: 'TWO_FACTOR_ENROLLMENT',
});

export class TwoFactorLoginService {
  #userService;

  #twoFactorRepository;

  #verifier;

  #challengeService;

  #setupCodeService;

  #loginHistoryRepository;

  #auditLogger;

  #accountSecurityNotifier;

  constructor({
    userService,
    twoFactorRepository,
    verifier,
    challengeService,
    setupCodeService,
    loginHistoryRepository,
    auditLogger,
    accountSecurityNotifier,
  }) {
    this.#userService = userService;
    this.#twoFactorRepository = twoFactorRepository;
    this.#verifier = verifier;
    this.#challengeService = challengeService;
    this.#setupCodeService = setupCodeService;
    this.#loginHistoryRepository = loginHistoryRepository;
    this.#auditLogger = auditLogger;
    this.#accountSecurityNotifier = accountSecurityNotifier;
  }

  async isEnabled(userId) {
    return Boolean(await this.#twoFactorRepository.findByUserId(userId));
  }

  /**
   * @returns {Promise<{ nextStep: string, token: string, expiresAt: Date }|null>}
   *   `null` when the password alone is enough for this account
   */
  async begin(userId, roleCodes) {
    const factor = await this.#twoFactorRepository.findByUserId(userId);
    if (factor) {
      const challenge = await this.#challengeService.issue({
        userId,
        purpose: CHALLENGE_PURPOSE.LOGIN_VERIFY,
      });
      return { nextStep: SIGN_IN_STEP.VERIFICATION, ...challenge };
    }
    if (!isTwoFactorMandatory(roleCodes)) return null;
    const challenge = await this.#challengeService.issue({
      userId,
      purpose: CHALLENGE_PURPOSE.LOGIN_ENROLL,
    });
    return { nextStep: SIGN_IN_STEP.ENROLLMENT, ...challenge };
  }

  async #recordFailure(userId, snapshot, context, connection) {
    await this.#loginHistoryRepository.record(
      {
        userId,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        success: false,
      },
      connection,
    );
    await this.#auditLogger.record(
      {
        // Whoever typed the code has not proved to be the account's owner.
        actorId: null,
        action: 'auth.two_factor_failed',
        targetType: 'user',
        targetId: userId,
        afterSnapshot: snapshot,
        ipAddress: context.ipAddress,
        userAgent: context.userAgent,
        requestId: context.requestId,
      },
      connection,
    );
  }

  /** @returns {Promise<{ userId: number, recoveryCodesRemaining: number|null }>} */
  async verify({ challengeToken, code, recoveryCode }, context = {}) {
    return this.#challengeService.answer(
      challengeToken,
      [CHALLENGE_PURPOSE.LOGIN_VERIFY],
      async ({ userId }, connection) => {
        const result = await this.#verifier.verify(
          userId,
          { code, recoveryCode },
          connection,
        );
        if (result === FACTOR_RESULT.NOT_ENABLED) {
          // Turned off or reset since the password was checked: whether a
          // second factor is needed has to be decided again.
          return { error: challengeExpired() };
        }
        if (result !== FACTOR_RESULT.ACCEPTED) {
          await this.#recordFailure(
            userId,
            { result, method: recoveryCode ? 'recovery_code' : 'totp' },
            context,
            connection,
          );
          return {
            error: toFactorError(result),
            isWrongCode: result === FACTOR_RESULT.WRONG_CODE,
          };
        }
        const recoveryCodesRemaining = recoveryCode
          ? await this.#twoFactorRepository.countUnusedRecoveryCodes(
              userId,
              connection,
            )
          : null;
        return { value: { userId, recoveryCodesRemaining } };
      },
    );
  }

  /**
   * The secret to add to an authenticator app, in exchange for the setup
   * code. Asking again for the same challenge returns the same secret. The
   * setup code itself is used up when the enrollment is confirmed.
   */
  async getEnrollment({ challengeToken, setupCode }, context = {}) {
    const { userId, secret } = await this.#challengeService.advance(
      challengeToken,
      [CHALLENGE_PURPOSE.LOGIN_ENROLL],
      async (challenge, connection) => {
        const isRightCode = await this.#setupCodeService.matches(
          challenge.userId,
          setupCode,
          connection,
        );
        if (!isRightCode) {
          await this.#recordFailure(
            challenge.userId,
            { result: FACTOR_RESULT.WRONG_CODE, method: 'setup_code' },
            context,
            connection,
          );
          return { error: setupCodeInvalid(), isWrongCode: true };
        }
        const value = {
          userId: challenge.userId,
          secret: challenge.secretEncrypted
            ? decryptTwoFactorSecret(
                challenge.secretEncrypted,
                challenge.userId,
              )
            : createTotpSecret(),
        };
        if (!challenge.secretEncrypted) {
          await this.#challengeService.setSecret(
            challenge.id,
            encryptTwoFactorSecret(value.secret, challenge.userId),
            connection,
          );
        }
        return { value };
      },
    );
    const user = await this.#userService.findById(userId);
    return { secret, uri: buildTotpUri(secret, user.email) };
  }

  /** @returns {Promise<{ userId: number, recoveryCodes: string[] }>} */
  async confirmEnrollment({ challengeToken, code }, context = {}) {
    const enrollment = await this.#challengeService.answer(
      challengeToken,
      [CHALLENGE_PURPOSE.LOGIN_ENROLL],
      async ({ userId, secretEncrypted }, connection) => {
        if (!secretEncrypted) return { error: challengeExpired() };
        const secret = decryptTwoFactorSecret(secretEncrypted, userId);
        const step = matchTotpStep({ secret, code });
        if (step === null) {
          await this.#recordFailure(
            userId,
            { result: FACTOR_RESULT.WRONG_CODE, method: 'enrollment' },
            context,
            connection,
          );
          return { error: codeInvalid(), isWrongCode: true };
        }
        if (!(await this.#setupCodeService.consume(userId, connection))) {
          return { error: challengeExpired() };
        }
        try {
          const recoveryCodes = await this.#verifier.activate(
            { userId, secret, step },
            connection,
          );
          await this.#auditLogger.record(
            {
              actorId: userId,
              action: 'auth.two_factor_enabled',
              targetType: 'user',
              targetId: userId,
              afterSnapshot: { duringSignIn: true },
              ipAddress: context.ipAddress,
              userAgent: context.userAgent,
              requestId: context.requestId,
            },
            connection,
          );
          return { value: { userId, recoveryCodes } };
        } catch (err) {
          // Another enrollment of this account finished first; its
          // authenticator stays and this one is never activated.
          if (err instanceof ConflictError) return { error: alreadyEnabled() };
          throw err;
        }
      },
    );
    this.#accountSecurityNotifier.notify({
      user: await this.#userService.findById(enrollment.userId),
      change: ACCOUNT_SECURITY_CHANGE.TWO_FACTOR_ENABLED,
      locale: context.locale,
    });
    return enrollment;
  }
}

export default TwoFactorLoginService;
