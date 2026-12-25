/**
 * EmailVerificationService — proving the address of an account that already
 * exists (Phase 1.8 closure). Accounts created since are verified from the
 * start (`RegistrationService`); an older unverified one keeps signing in
 * and is stopped only at what needs a verified address
 * (`guards/requireVerifiedEmail.js`), where it can ask for this link.
 *
 * The link works only for the account that asked for it, while signed in to
 * it: a stranger who receives the email of an account registered with their
 * address cannot vouch for that account by clicking.
 */

import {
  createSecretToken,
  hashSecretToken,
} from '../../../core/domain/secretToken.js';
import { emailLimitReached, linkInvalid } from './emailVerificationErrors.js';

const EXPIRY_HOURS = 24;
const MS_PER_HOUR = 3_600_000;

export class EmailVerificationService {
  #userService;

  #tokenRepository;

  #accountEmailSender;

  #emailSendLimiter;

  #auditLogger;

  #runInTransaction;

  constructor({
    userService,
    tokenRepository,
    accountEmailSender,
    emailSendLimiter,
    auditLogger,
    runInTransaction,
  }) {
    this.#userService = userService;
    this.#tokenRepository = tokenRepository;
    this.#accountEmailSender = accountEmailSender;
    this.#emailSendLimiter = emailSendLimiter;
    this.#auditLogger = auditLogger;
    this.#runInTransaction = runInTransaction;
  }

  /** @returns {Promise<{ isVerified: boolean }>} `true`: nothing to do, no email sent */
  async request(userId, locale) {
    const user = await this.#userService.findById(userId);
    if (user.isEmailVerified) return { isVerified: true };
    this.#accountEmailSender.assertAvailable();
    if (!(await this.#emailSendLimiter.allow(user.normalizedEmail))) {
      throw emailLimitReached();
    }
    const { token, tokenHash } = createSecretToken();
    const createdAt = new Date();
    await this.#tokenRepository.replace({
      userId,
      tokenHash,
      expiresAt: new Date(createdAt.getTime() + EXPIRY_HOURS * MS_PER_HOUR),
      createdAt,
    });
    await this.#accountEmailSender.send({
      template: 'auth.email_verification_requested',
      paths: { verifyUrl: `/account/verify-email/${token}` },
      locale,
      recipient: user.email,
    });
    return { isVerified: false };
  }

  async confirm(userId, token, context = {}) {
    const isConfirmed = await this.#runInTransaction(async (connection) => {
      const isConsumed = await this.#tokenRepository.consume(
        { userId, tokenHash: hashSecretToken(token), now: new Date() },
        connection,
      );
      if (!isConsumed) return false;
      await this.#userService.markEmailVerifiedSystemInternal(
        userId,
        connection,
      );
      await this.#auditLogger.record(
        {
          actorId: userId,
          action: 'user.email_verified',
          targetType: 'user',
          targetId: userId,
          afterSnapshot: { method: 'link' },
          ipAddress: context.ipAddress,
          userAgent: context.userAgent,
          requestId: context.requestId,
        },
        connection,
      );
      return true;
    });
    if (!isConfirmed) throw linkInvalid();
  }
}

export default EmailVerificationService;
