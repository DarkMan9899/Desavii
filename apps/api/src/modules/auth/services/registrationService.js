/**
 * RegistrationService — creating an account whose email address is proven
 * (owner decision, Phase 1.8 closure).
 *
 * `request` stores a pending registration and sends one email. It does the
 * same work and gives the same answer whether or not the address already
 * has an account; only the email differs, and only the mailbox's owner can
 * read that: a link to confirm, or a note that the account exists already.
 *
 * `confirm` creates the account. It needs the link AND the password chosen
 * at registration. The link alone would not do: someone could register a
 * stranger's address with a password of their own and let the stranger's
 * click open the account for them. Opening the link changes nothing, so a
 * mail scanner that follows it does no harm.
 */

import {
  hashPassword,
  verifyPassword,
} from '../../../core/domain/passwordHasher.js';
import {
  createSecretToken,
  hashSecretToken,
} from '../../../core/domain/secretToken.js';
import { findLanguageIdByCode } from '../../../infrastructure/database/repositories/languageRepository.js';
import { assertPasswordNotBlocklisted } from '../../../validation/newPassword.js';
import {
  emailLimitReached,
  linkInvalid,
  registrationOver,
  registrationPasswordIncorrect,
} from './emailVerificationErrors.js';

const DEFAULT_ROLE_CODE = 'CUSTOMER';
const EXPIRY_HOURS = 24;
const MS_PER_HOUR = 3_600_000;
const MAX_ATTEMPTS = 10;

function isLive(registration) {
  return (
    registration !== null &&
    registration.attempts < MAX_ATTEMPTS &&
    registration.expiresAt.getTime() > Date.now()
  );
}

export class RegistrationService {
  #userService;

  #pendingRegistrationRepository;

  #accountEmailSender;

  #emailSendLimiter;

  #runInTransaction;

  #resolveLanguageId;

  constructor({
    userService,
    pendingRegistrationRepository,
    accountEmailSender,
    emailSendLimiter,
    runInTransaction,
    resolveLanguageId = findLanguageIdByCode,
  }) {
    this.#userService = userService;
    this.#pendingRegistrationRepository = pendingRegistrationRepository;
    this.#accountEmailSender = accountEmailSender;
    this.#emailSendLimiter = emailSendLimiter;
    this.#runInTransaction = runInTransaction;
    this.#resolveLanguageId = resolveLanguageId;
  }

  async #assertMaySend(normalizedEmail) {
    if (await this.#emailSendLimiter.allow(normalizedEmail)) return;
    throw emailLimitReached();
  }

  async #sendEmail({ email, normalizedEmail }, token, locale) {
    const account =
      await this.#userService.findByNormalizedEmail(normalizedEmail);
    await this.#accountEmailSender.send(
      account
        ? {
            template: 'auth.registration_account_exists',
            paths: {
              loginUrl: '/auth/login',
              resetUrl: '/auth/forgot-password',
            },
            locale,
            recipient: account.email,
          }
        : {
            template: 'auth.registration_confirm',
            paths: { confirmUrl: `/auth/verify-email/${token}` },
            locale,
            recipient: email,
          },
    );
  }

  /**
   * Only the fields named here are kept. Nothing in the request can choose
   * a role, a company membership, a status or a verification state.
   * @returns {Promise<{ resendToken: string, expiresAt: Date }>}
   */
  async request({ locale, password, ...input }) {
    this.#accountEmailSender.assertAvailable();
    assertPasswordNotBlocklisted(password, input, 'body.password');
    const normalizedEmail = input.email.trim().toLowerCase();
    await this.#assertMaySend(normalizedEmail);

    const link = createSecretToken();
    const resend = createSecretToken();
    const createdAt = new Date();
    const expiresAt = new Date(
      createdAt.getTime() + EXPIRY_HOURS * MS_PER_HOUR,
    );
    const registration = {
      email: input.email,
      normalizedEmail,
      passwordHash: await hashPassword(password),
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone ?? null,
      tokenHash: link.tokenHash,
      resendTokenHash: resend.tokenHash,
      expiresAt,
      createdAt,
    };
    await this.#pendingRegistrationRepository.create(registration);
    await this.#sendEmail(registration, link.token, locale);
    return { resendToken: resend.token, expiresAt };
  }

  /** Sends the email again, with a new link; the earlier link stops working. */
  async resend({ resendToken, locale }) {
    this.#accountEmailSender.assertAvailable();
    const registration =
      await this.#pendingRegistrationRepository.findByResendTokenHash(
        hashSecretToken(resendToken),
      );
    if (!isLive(registration)) throw registrationOver();
    await this.#assertMaySend(registration.normalizedEmail);
    const { token, tokenHash } = createSecretToken();
    await this.#pendingRegistrationRepository.replaceToken(
      registration.id,
      tokenHash,
    );
    await this.#sendEmail(registration, token, locale);
  }

  /**
   * Creates the verified account with exactly the default global role, and
   * uses the registration up in the same transaction. A wrong password is
   * thrown only after the transaction saved the counted attempt.
   *
   * `locale` is the site language the link was opened in. It becomes the
   * account's language, which every later email is written in; the person
   * can change it in the profile.
   * @returns {Promise<object>} the new user
   */
  async confirm({ token, password, locale = null }) {
    const outcome = await this.#runInTransaction(async (connection) => {
      const registration =
        await this.#pendingRegistrationRepository.lockByTokenHash(
          hashSecretToken(token),
          connection,
        );
      if (!isLive(registration)) return { error: linkInvalid() };
      if (!(await verifyPassword(registration.passwordHash, password))) {
        await this.#pendingRegistrationRepository.recordAttempt(
          registration.id,
          connection,
        );
        return { error: registrationPasswordIncorrect() };
      }
      const user = await this.#userService.createVerifiedUser(
        {
          email: registration.email,
          passwordHash: registration.passwordHash,
          firstName: registration.firstName,
          lastName: registration.lastName,
          phone: registration.phone,
          preferredLanguageId: locale
            ? await this.#resolveLanguageId(locale, connection)
            : null,
          roleCode: DEFAULT_ROLE_CODE,
        },
        connection,
      );
      await this.#pendingRegistrationRepository.delete(
        registration.id,
        connection,
      );
      return { user };
    });
    if (outcome.error) throw outcome.error;
    return outcome.user;
  }
}

export default RegistrationService;
