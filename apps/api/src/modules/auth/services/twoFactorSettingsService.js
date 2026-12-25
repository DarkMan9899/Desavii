/**
 * TwoFactorSettingsService — managing the second factor while signed in
 * (Phase 1.8): turn on, replace the authenticator, renew recovery codes,
 * turn off, and the operator's reset.
 *
 * A live session is not enough for any change: the password is asked again,
 * and, once a second factor is on, a code from it (OWASP MFA guidance).
 * Changing the factor ends the account's other sessions, and the owner is
 * told of every change by email (TD-086). Accounts that must
 * use two-factor authentication can replace their authenticator but never
 * turn it off.
 */

import {
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  LockedError,
} from '../../../errors/AppError.js';
import { verifyPassword } from '../../../core/domain/passwordHasher.js';
import { ACCOUNT_SECURITY_CHANGE } from '../../../core/domain/accountSecurityChange.js';
import { isTwoFactorMandatory } from '../../../core/domain/twoFactorPolicy.js';
import {
  buildTotpUri,
  createTotpSecret,
  matchTotpStep,
} from '../../../core/domain/totp.js';
import {
  decryptTwoFactorSecret,
  encryptTwoFactorSecret,
} from '../../../infrastructure/security/twoFactorSecretCipher.js';
import { FACTOR_RESULT } from './twoFactorVerifier.js';
import { CHALLENGE_PURPOSE } from './twoFactorChallengeService.js';
import { SESSION_END_REASON } from '../../../core/domain/sessionEndReason.js';
import {
  alreadyEnabled,
  challengeExpired,
  codeInvalid,
  notEnabled,
  toFactorError,
} from './twoFactorErrors.js';

const SETUP_PURPOSES = [CHALLENGE_PURPOSE.SETUP, CHALLENGE_PURPOSE.REPLACE];

export class TwoFactorSettingsService {
  #userService;

  #twoFactorRepository;

  #verifier;

  #challengeService;

  #setupCodeService;

  #sessionService;

  #loginAttemptTracker;

  #auditLogger;

  #accountSecurityNotifier;

  #runInTransaction;

  constructor({
    userService,
    twoFactorRepository,
    verifier,
    challengeService,
    setupCodeService,
    sessionService,
    loginAttemptTracker,
    auditLogger,
    accountSecurityNotifier,
    runInTransaction,
  }) {
    this.#userService = userService;
    this.#twoFactorRepository = twoFactorRepository;
    this.#verifier = verifier;
    this.#challengeService = challengeService;
    this.#setupCodeService = setupCodeService;
    this.#sessionService = sessionService;
    this.#loginAttemptTracker = loginAttemptTracker;
    this.#auditLogger = auditLogger;
    this.#accountSecurityNotifier = accountSecurityNotifier;
    this.#runInTransaction = runInTransaction;
  }

  async getStatus(principal) {
    const factor = await this.#twoFactorRepository.findByUserId(
      principal.userId,
    );
    return {
      isEnabled: Boolean(factor),
      isMandatory: isTwoFactorMandatory(principal.roles),
      enabledAt: factor?.enabledAt ?? null,
      recoveryCodesRemaining: factor
        ? await this.#twoFactorRepository.countUnusedRecoveryCodes(
            principal.userId,
          )
        : 0,
    };
  }

  async #audit(userId, action, snapshot, context, connection) {
    await this.#auditLogger.record(
      {
        actorId: userId,
        action,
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

  /** Shares the sign-in lockout, so a stolen session cannot guess here instead. */
  async #confirmPassword(userId, password) {
    const user = await this.#userService.findById(userId);
    if (await this.#loginAttemptTracker.isLocked(user.normalizedEmail)) {
      throw new LockedError();
    }
    if (!(await verifyPassword(user.passwordHash, password))) {
      await this.#loginAttemptTracker.recordFailure(user.normalizedEmail);
      throw new AuthenticationError(
        'The current password is incorrect.',
        'INVALID_CREDENTIALS',
      );
    }
    await this.#loginAttemptTracker.reset(user.normalizedEmail);
    return user;
  }

  /**
   * Checks the current second factor and, when it is right, runs `work` in
   * the same transaction. A refusal is thrown only after the transaction
   * committed the counted failure.
   */
  async #withCurrentFactor(userId, presented, context, work) {
    const outcome = await this.#runInTransaction(async (connection) => {
      const result = await this.#verifier.verify(userId, presented, connection);
      if (result === FACTOR_RESULT.ACCEPTED) {
        return { value: await work(connection) };
      }
      if (result !== FACTOR_RESULT.NOT_ENABLED) {
        await this.#audit(
          userId,
          'auth.two_factor_failed',
          { result, method: 'settings' },
          context,
          connection,
        );
      }
      return { error: toFactorError(result) };
    });
    if (outcome.error) throw outcome.error;
    return outcome.value;
  }

  /**
   * Starts adding an authenticator — a first one, or a replacement, which
   * additionally needs a code from the current one (or a recovery code).
   * The current authenticator keeps working until the new one is confirmed.
   */
  async startSetup(principal, { password, code, recoveryCode }, context = {}) {
    const { userId, sessionId } = principal;
    const user = await this.#confirmPassword(userId, password);
    const factor = await this.#twoFactorRepository.findByUserId(userId);
    if (factor) {
      await this.#withCurrentFactor(
        userId,
        { code, recoveryCode },
        context,
        async () => {},
      );
    }
    const secret = createTotpSecret();
    await this.#challengeService.cancelAllForUser(userId, {
      purposes: SETUP_PURPOSES,
    });
    const challenge = await this.#challengeService.issue({
      userId,
      sessionId,
      purpose: factor ? CHALLENGE_PURPOSE.REPLACE : CHALLENGE_PURPOSE.SETUP,
      secretEncrypted: encryptTwoFactorSecret(secret, userId),
    });
    return { ...challenge, secret, uri: buildTotpUri(secret, user.email) };
  }

  /** @returns {Promise<string[]>} the recovery codes of the new authenticator */
  async confirmSetup(principal, { challengeToken, code }, context = {}) {
    const { userId, sessionId } = principal;
    const setup = await this.#challengeService.answer(
      challengeToken,
      SETUP_PURPOSES,
      async (challenge, connection) => {
        if (challenge.userId !== userId || challenge.sessionId !== sessionId) {
          return { error: challengeExpired() };
        }
        const secret = decryptTwoFactorSecret(
          challenge.secretEncrypted,
          userId,
        );
        const step = matchTotpStep({ secret, code });
        if (step === null) return { error: codeInvalid(), isWrongCode: true };

        const isReplacement = challenge.purpose === CHALLENGE_PURPOSE.REPLACE;
        if (
          isReplacement &&
          !(await this.#twoFactorRepository.delete(userId, connection))
        ) {
          return { error: notEnabled() };
        }
        let recoveryCodes;
        try {
          recoveryCodes = await this.#verifier.activate(
            { userId, secret, step },
            connection,
          );
        } catch (err) {
          if (err instanceof ConflictError) return { error: alreadyEnabled() };
          throw err;
        }
        await this.#sessionService.markTwoFactorVerified(sessionId, connection);
        await this.#sessionService.endAllForUser(
          userId,
          SESSION_END_REASON.TWO_FACTOR_CHANGED,
          { exceptSessionId: sessionId, connection },
        );
        await this.#audit(
          userId,
          isReplacement
            ? 'auth.two_factor_replaced'
            : 'auth.two_factor_enabled',
          null,
          context,
          connection,
        );
        return {
          value: {
            recoveryCodes,
            change: isReplacement
              ? ACCOUNT_SECURITY_CHANGE.TWO_FACTOR_REPLACED
              : ACCOUNT_SECURITY_CHANGE.TWO_FACTOR_ENABLED,
          },
        };
      },
    );
    this.#accountSecurityNotifier.notify({
      user: await this.#userService.findById(userId),
      change: setup.change,
      locale: context.locale,
    });
    return setup.recoveryCodes;
  }

  /** @returns {Promise<string[]>} */
  async regenerateRecoveryCodes(
    principal,
    { password, code, recoveryCode },
    context = {},
  ) {
    const { userId } = principal;
    const user = await this.#confirmPassword(userId, password);
    const recoveryCodes = await this.#withCurrentFactor(
      userId,
      { code, recoveryCode },
      context,
      async (connection) => {
        const newCodes = await this.#verifier.regenerateRecoveryCodes(
          userId,
          connection,
        );
        await this.#audit(
          userId,
          'auth.recovery_codes_regenerated',
          null,
          context,
          connection,
        );
        return newCodes;
      },
    );
    this.#accountSecurityNotifier.notify({
      user,
      change: ACCOUNT_SECURITY_CHANGE.RECOVERY_CODES_REGENERATED,
      locale: context.locale,
    });
    return recoveryCodes;
  }

  async disable(principal, { password, code, recoveryCode }, context = {}) {
    const { userId, sessionId, roles } = principal;
    if (isTwoFactorMandatory(roles)) {
      throw new AuthorizationError(
        'Two-factor authentication is required for this account and cannot be turned off.',
        'TWO_FACTOR_MANDATORY',
      );
    }
    const user = await this.#confirmPassword(userId, password);
    await this.#withCurrentFactor(
      userId,
      { code, recoveryCode },
      context,
      async (connection) => {
        await this.#twoFactorRepository.delete(userId, connection);
        await this.#sessionService.endAllForUser(
          userId,
          SESSION_END_REASON.TWO_FACTOR_CHANGED,
          { exceptSessionId: sessionId, connection },
        );
        await this.#audit(
          userId,
          'auth.two_factor_disabled',
          null,
          context,
          connection,
        );
      },
    );
    this.#accountSecurityNotifier.notify({
      user,
      change: ACCOUNT_SECURITY_CHANGE.TWO_FACTOR_DISABLED,
      locale: context.locale,
    });
  }

  /**
   * Removes a lost second factor. Reachable only from the server command
   * `auth:reset-two-factor` (owner decision, Phase 1.8) — no route calls
   * it. Every session ends, and an account that must use two-factor
   * authentication gets a setup code for adding a new authenticator.
   * @returns {Promise<{ wasEnabled: boolean, setupCode: { code: string, expiresAt: Date }|null }>}
   */
  async resetByOperator(userId) {
    const outcome = await this.#runInTransaction(async (connection) => {
      const wasEnabled = await this.#twoFactorRepository.delete(
        userId,
        connection,
      );
      await this.#challengeService.cancelAllForUser(userId, {}, connection);
      await this.#sessionService.endAllForUser(
        userId,
        SESSION_END_REASON.TWO_FACTOR_CHANGED,
        { connection },
      );
      const roleCodes = await this.#userService.getRoleCodes(userId);
      await this.#auditLogger.record(
        {
          actorId: null,
          action: 'auth.two_factor_reset_by_operator',
          targetType: 'user',
          targetId: userId,
          afterSnapshot: { wasEnabled },
        },
        connection,
      );
      const setupCode = isTwoFactorMandatory(roleCodes)
        ? await this.#setupCodeService.issueByOperator(
            { userId, roleCodes },
            connection,
          )
        : null;
      return { wasEnabled, setupCode };
    });
    if (outcome.wasEnabled) {
      // Awaited, unlike elsewhere: the command's process ends right after.
      await this.#accountSecurityNotifier.notify({
        user: await this.#userService.findById(userId),
        change: ACCOUNT_SECURITY_CHANGE.TWO_FACTOR_RESET_BY_OPERATOR,
      });
    }
    return outcome;
  }
}

export default TwoFactorSettingsService;
