/**
 * PasswordResetService — recovering an account by email link (part of the
 * Auth module; split out of `AuthenticationService` in Phase 1.8).
 *
 * `API_SPECIFICATION.md` §27. A reset replaces the password only: it ends
 * every session, and an account with two-factor authentication still needs
 * its second factor at the next sign-in.
 */

import { hashPassword } from '../../../core/domain/passwordHasher.js';
import {
  createSecretToken,
  hashSecretToken,
} from '../../../core/domain/secretToken.js';
import { isAccountBlocked } from '../../../core/domain/twoFactorPolicy.js';
import { ConflictError, NotFoundError } from '../../../errors/AppError.js';
import { getModuleLogger } from '../../../logging/logger.js';
import { assertPasswordNotBlocklisted } from '../../../validation/newPassword.js';
import { EMAIL_KIND } from '../../../core/domain/emailKind.js';
import { ACCOUNT_SECURITY_CHANGE } from '../../../core/domain/accountSecurityChange.js';
import { SESSION_END_REASON } from '../../../core/domain/sessionEndReason.js';
import { renderAccountEmail } from './accountEmail.js';
import { emailLimitReached } from './emailVerificationErrors.js';

const log = getModuleLogger('auth');

// Deliberately much shorter than the staff-invitation token's 7 days
// (`partnerStaffService.js`'s `INVITATION_EXPIRY_DAYS`) — a password
// reset is a higher-stakes credential-recovery action, so a narrower
// window that limits how long a leaked/forwarded email link stays
// dangerous is the right tradeoff here, unlike an invitation link, which
// is a lower-stakes convenience with no live-secret window to shrink.
const PASSWORD_RESET_EXPIRY_MINUTES = 60;
const MS_PER_MINUTE = 60 * 1000;
/** How long a request that could not be sent is tried again: as long as a link lives. */
const REQUEST_LIFETIME_MS = PASSWORD_RESET_EXPIRY_MINUTES * MS_PER_MINUTE;

function resetLinkInvalid() {
  return new NotFoundError(
    'This password reset link is invalid or has already been used.',
    'RESET_TOKEN_INVALID',
  );
}

export class PasswordResetService {
  #userService;

  #passwordResetTokenRepository;

  #sessionService;

  #accountEmailSender;

  #emailOutboxService;

  #emailSendLimiter;

  #accountSecurityNotifier;

  #auditLogger;

  constructor({
    userService,
    passwordResetTokenRepository,
    sessionService,
    accountEmailSender,
    emailOutboxService,
    emailSendLimiter,
    accountSecurityNotifier,
    auditLogger,
  }) {
    this.#userService = userService;
    this.#passwordResetTokenRepository = passwordResetTokenRepository;
    this.#sessionService = sessionService;
    this.#accountEmailSender = accountEmailSender;
    this.#emailOutboxService = emailOutboxService;
    this.#emailSendLimiter = emailSendLimiter;
    this.#accountSecurityNotifier = accountSecurityNotifier;
    this.#auditLogger = auditLogger;
    emailOutboxService.registerComposer(EMAIL_KIND.PASSWORD_RESET, (email) =>
      this.#compose(email),
    );
  }

  /**
   * Always resolves the same way regardless of whether `email` matches a
   * real account — the controller returns one identical response either
   * way (API_SPECIFICATION-style account-enumeration avoidance: a caller
   * must not be able to tell "no such account" apart from "email sent"
   * by the response shape, status or timing. TD-053: both cases answer after
   * the same single lookup; storing and sending the email happen afterwards,
   * so neither their duration nor a delivery failure shows in the response —
   * the email outbox tries again instead). No email is sent, and
   * nothing is written, for an email that doesn't match an account — there
   * is nothing to reset and no recipient to notify. When no provider can
   * deliver email at all, every address gets that same refusal instead.
   *
   * The hourly limit is counted before the lookup, so it too answers alike
   * for every address. Somebody else using it up does not lock the owner
   * out: the last link they were sent works for that same hour.
   */
  async requestPasswordReset({ email, locale }, context = {}) {
    this.#accountEmailSender.assertAvailable();
    const normalizedEmail = email.trim().toLowerCase();
    if (!(await this.#emailSendLimiter.allow(normalizedEmail))) {
      throw emailLimitReached();
    }
    const user = await this.#userService.findByNormalizedEmail(normalizedEmail);

    if (user && !isAccountBlocked(user.statusCode)) {
      this.#sendPasswordReset(user, locale, context).catch((err) => {
        log.error({ err, userId: user.id }, 'password reset email failed');
      });
    }
    return { requested: true };
  }

  async #sendPasswordReset(user, locale, context) {
    const emailId = await this.#emailOutboxService.enqueue({
      kind: EMAIL_KIND.PASSWORD_RESET,
      userId: user.id,
      recipientEmail: user.email,
      locale,
      lifetimeMs: REQUEST_LIFETIME_MS,
      replacesWaiting: true,
    });
    await this.#auditLogger.record({
      actorId: user.id,
      action: 'auth.password_reset_requested',
      targetType: 'user',
      targetId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
    await this.#emailOutboxService.deliver(emailId);
  }

  /**
   * The link is made when the email is about to be sent, so it is never old
   * and is never stored: the outbox holds only the request.
   */
  async #compose({ userId, locale }) {
    const user = await this.#userService.findById(userId);
    if (!user || isAccountBlocked(user.statusCode)) return null;
    const { token, tokenHash } = createSecretToken();
    const expiresAt = new Date(
      Date.now() + PASSWORD_RESET_EXPIRY_MINUTES * MS_PER_MINUTE,
    );

    // A fresh request supersedes any earlier, still-unused link for this
    // account — same "resend simply supersedes the previous link" choice
    // `partnerStaffService.js#inviteStaff` already makes, for the same
    // reason: an abandoned older link should stop working once a newer
    // one exists, rather than leaving two simultaneously valid.
    await this.#passwordResetTokenRepository.invalidateAllForUser(user.id);
    await this.#passwordResetTokenRepository.create({
      userId: user.id,
      tokenHash,
      expiresAt,
    });

    return {
      ...renderAccountEmail({
        template: 'auth.password_reset_requested',
        paths: { resetUrl: `/auth/reset-password/${token}` },
        locale,
      }),
      isNewEachTime: true,
    };
  }

  /**
   * Consumes a single-use reset token and sets a new password. Unlike
   * `requestPasswordReset` above, this step is safe to be specific about
   * *why* it failed (expired vs. invalid/already-used) — possession of
   * the token already proves the caller received the email, so there is
   * no account-existence signal left to protect at this step.
   */
  async resetPassword({ token, newPassword }, context = {}) {
    const record = await this.#passwordResetTokenRepository.findByTokenHash(
      hashSecretToken(token),
    );
    if (!record || record.usedAt) throw resetLinkInvalid();
    if (record.expiresAt.getTime() < Date.now()) {
      throw new ConflictError(
        'This password reset link has expired. Request a new one.',
        'RESET_TOKEN_EXPIRED',
      );
    }

    const user = await this.#userService.findById(record.userId);
    if (!user || isAccountBlocked(user.statusCode)) throw resetLinkInvalid();

    assertPasswordNotBlocklisted(newPassword, user, 'body.newPassword');
    const newPasswordHash = await hashPassword(newPassword);
    // Used up before the password is set: of several requests with the same
    // link at the same moment, only one may choose the password.
    if (!(await this.#passwordResetTokenRepository.consume(record.id))) {
      throw resetLinkInvalid();
    }
    await this.#userService.setPasswordHashSystemInternal(
      user.id,
      newPasswordHash,
    );
    // The link was read in the account's mailbox, which proves the address
    // just as a verification link does.
    if (!user.isEmailVerified) {
      await this.#userService.markEmailVerifiedSystemInternal(user.id);
    }
    // Defense in depth beyond the single token just consumed — an older,
    // still-unexpired reset link for the same account (e.g. one from a
    // prior request that the fresh-request supersession in
    // `requestPasswordReset` didn't reach, or a narrow race with a
    // second concurrent request) must not remain usable once the
    // password it would reset has already changed.
    await this.#passwordResetTokenRepository.invalidateAllForUser(user.id);
    // A password reset is exactly the "credential may have been
    // compromised" scenario `logoutAll` exists for — every existing
    // session is force-logged-out, same mechanism `POST /auth/logout-all`
    // already exposes to a signed-in user, applied here on the user's
    // behalf since they are, by definition, signed out during a reset.
    // The second factor, if any, is untouched: the new password alone does
    // not sign an account with two-factor authentication in.
    await this.#sessionService.endAllForUser(
      user.id,
      SESSION_END_REASON.PASSWORD_CHANGED,
    );

    await this.#auditLogger.record({
      actorId: user.id,
      action: 'auth.password_reset_completed',
      targetType: 'user',
      targetId: user.id,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
    this.#accountSecurityNotifier.notify({
      user,
      change: ACCOUNT_SECURITY_CHANGE.PASSWORD_RESET,
      locale: context.locale,
    });

    return { reset: true };
  }
}

export default PasswordResetService;
