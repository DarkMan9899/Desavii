/**
 * EmailOutboxService — sends the emails nobody is waiting for on screen:
 * booking and other notifications, security notices, password-reset links
 * (TD-096). `enqueue` writes the email to the database; `deliver` tries to
 * send it at once; `sendDue`, called every minute, repeats what failed.
 *
 * - An email is tried again, with growing pauses, until the provider accepts
 *   it, refuses it for good, or it is no longer worth sending (`expiresAt`).
 * - One process sends an email at a time (`claim`). If it dies after the
 *   provider accepted but before that was written down, the next try carries
 *   the same idempotency key and the provider does not send it twice. Resend
 *   remembers a key for 24 hours, longer than the longest pause here.
 * - The text is made at each try by the composer of its kind, so a link in
 *   it is always fresh, and the table holds no secret.
 *
 * Registration and address confirmation do not come here: the person is
 * waiting on the page and is told at once when the email cannot be sent.
 */

import { randomUUID } from 'node:crypto';
import { EMAIL_STATUS } from '../../../core/domain/emailKind.js';
import { createErrorTracker } from '../../../infrastructure/observability/createErrorTracker.js';
import { getModuleLogger } from '../../../logging/logger.js';

const MINUTE_MS = 60 * 1000;
const HOUR_MS = 60 * MINUTE_MS;

/** Long enough to outlast an outage over a weekend. */
const DEFAULT_LIFETIME_MS = 72 * HOUR_MS;
/** Far longer than one try can take, the provider's own retries included. */
const LEASE_MS = 5 * MINUTE_MS;
/** Pause after the first, second, … failed try; the last one repeats. */
const RETRY_PAUSES_MS = [
  MINUTE_MS,
  5 * MINUTE_MS,
  15 * MINUTE_MS,
  30 * MINUTE_MS,
  HOUR_MS,
  3 * HOUR_MS,
  6 * HOUR_MS,
];
const EMAILS_PER_SWEEP = 100;
/** Finished emails keep an address, so they are not kept forever. */
const RETENTION_MS = 30 * 24 * HOUR_MS;
const ERROR_MAX_LENGTH = 100;
const NO_PROVIDER = 'NO_PROVIDER';

const log = getModuleLogger('notifications:email-outbox');

export class EmailOutboxService {
  #repository;

  #emailDeliveryRepository;

  #emailAdapter;

  #errorTracker;

  #composers = new Map();

  constructor({
    repository,
    emailDeliveryRepository,
    emailAdapter,
    errorTracker = createErrorTracker(),
  }) {
    this.#repository = repository;
    this.#emailDeliveryRepository = emailDeliveryRepository;
    this.#emailAdapter = emailAdapter;
    this.#errorTracker = errorTracker;
  }

  /**
   * @param {string} kind - an `EMAIL_KIND`
   * @param {(email: object) => Promise<{ subject: string, body: string, isNewEachTime?: boolean }|null>} compose
   *   `null` when there is nothing to say any more; `isNewEachTime` when the
   *   text differs between tries, so that they cannot share a key
   */
  registerComposer(kind, compose) {
    this.#composers.set(kind, compose);
  }

  /** @returns {Promise<number|null>} the email's id; `null` when it exists already */
  async enqueue({
    kind,
    userId,
    recipientEmail,
    locale,
    notificationId = null,
    payload = null,
    lifetimeMs = DEFAULT_LIFETIME_MS,
    replacesWaiting = false,
  }) {
    const createdAt = new Date();
    if (replacesWaiting) {
      await this.#repository.replaceWaiting({ kind, userId, now: createdAt });
    }
    return this.#repository.create({
      idempotencyKey: randomUUID(),
      kind,
      userId,
      notificationId,
      recipientEmail,
      locale,
      payload,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + lifetimeMs),
    });
  }

  /** @returns {Promise<object>} what the provider, or the lack of one, answered */
  async #send(email) {
    if (!this.#emailAdapter.canDeliver) {
      return { delivered: false, reason: NO_PROVIDER };
    }
    try {
      const message = await this.#composers.get(email.kind)(email);
      if (!message) return { isObsolete: true };
      const { subject, body, isNewEachTime } = message;
      return await this.#emailAdapter.send(
        { subject, body },
        email.recipientEmail,
        {
          idempotencyKey: isNewEachTime
            ? `${email.idempotencyKey}:${email.attempts}`
            : email.idempotencyKey,
        },
      );
    } catch (err) {
      log.error({ err, emailId: email.id }, 'an email could not be prepared');
      return { delivered: false, reason: err.code ?? err.name };
    }
  }

  /** An email that will not be sent is something a person should look at. */
  #reportLost(email, status, reason) {
    const { id: emailId, kind, attempts } = email;
    log.error({ emailId, kind, attempts, status, reason }, 'an email was lost');
    this.#errorTracker.captureException(new Error('An email was lost.'), {
      emailId,
      kind,
      attempts,
      status,
      reason,
    });
  }

  async #recordFailure(email, { reason, isPermanent }) {
    const error = String(reason).slice(0, ERROR_MAX_LENGTH);
    const now = new Date();
    const pause =
      RETRY_PAUSES_MS[Math.min(email.attempts, RETRY_PAUSES_MS.length) - 1];
    const nextAttemptAt = new Date(now.getTime() + pause);
    if (!isPermanent && nextAttemptAt < email.expiresAt) {
      await this.#repository.postpone(email.id, { nextAttemptAt, error });
      return EMAIL_STATUS.PENDING;
    }
    const status = isPermanent ? EMAIL_STATUS.FAILED : EMAIL_STATUS.EXPIRED;
    await this.#repository.finish(email.id, {
      status,
      finishedAt: now,
      error,
    });
    this.#reportLost(email, status, error);
    return status;
  }

  /**
   * Tries one email now, unless it is not due, finished, or being sent by
   * another process.
   * @returns {Promise<string|null>} its `EMAIL_STATUS` afterwards; `null` when it was not tried
   */
  async deliver(id) {
    const now = new Date();
    const email = await this.#repository.claim(id, {
      now,
      leaseUntil: new Date(now.getTime() + LEASE_MS),
    });
    if (!email) return null;

    const result = await this.#send(email);
    if (result.isObsolete) {
      await this.#repository.finish(id, {
        status: EMAIL_STATUS.OBSOLETE,
        finishedAt: new Date(),
      });
      return EMAIL_STATUS.OBSOLETE;
    }
    const status = result.delivered
      ? EMAIL_STATUS.SENT
      : await this.#recordFailure(email, result);
    if (result.delivered) {
      await this.#repository.finish(id, {
        status,
        finishedAt: new Date(),
        messageId: result.messageId,
      });
    }
    // The history of every try, shown nowhere yet but kept per notification.
    if (email.notificationId && result.provider) {
      await this.#emailDeliveryRepository.create({
        notificationId: email.notificationId,
        recipientEmail: email.recipientEmail,
        provider: result.provider,
        status: result.delivered ? 'SENT' : 'FAILED',
        errorMessage: result.error ?? null,
      });
    }
    return status;
  }

  /**
   * Sends everything that is due. After the first failure that may pass, the
   * rest waits for the next run: during an outage that is one try a minute
   * and not one for every waiting email.
   */
  async sendDue() {
    const now = new Date();
    const expired = await this.#repository.expireOverdue(now);
    if (expired > 0) {
      log.error(
        { expired },
        'emails ran out of time before they could be sent',
      );
    }
    const ids = await this.#repository.findDueIds(now, EMAILS_PER_SWEEP);
    let sent = 0;
    // eslint-disable-next-line no-restricted-syntax -- one after another, stopping early
    for (const id of ids) {
      // eslint-disable-next-line no-await-in-loop -- as above
      const status = await this.deliver(id);
      if (status === EMAIL_STATUS.SENT) sent += 1;
      if (status === EMAIL_STATUS.PENDING) break;
    }
    return { due: ids.length, sent, expired };
  }

  /** @returns {Promise<number>} how many finished emails were removed */
  async deleteOld() {
    return this.#repository.deleteFinishedBefore(
      new Date(Date.now() - RETENTION_MS),
    );
  }
}

export default EmailOutboxService;
