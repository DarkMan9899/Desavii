/**
 * ResendEmailProvider — real `EmailChannelAdapter` adapter against
 * Resend's REST API (P0.3, Master Roadmap). `EMAIL_PROVIDER=resend` +
 * `RESEND_API_KEY` + `RESEND_FROM_ADDRESS` (see config/index.js) select it;
 * `ConsoleEmailProvider` stays the default everywhere no key is configured.
 *
 * Resend is not the only reasonable choice (Postmark/SES/SMTP all fit
 * the same `EmailChannelAdapter` port) — it's a genuinely simple, single
 * REST-call API, which keeps this adapter small and easy to swap later
 * without over-committing this codebase to one vendor.
 *
 * `delivered: true` means that Resend accepted the message. Whether it
 * reached the mailbox is shown only in Resend's own log, under the message
 * id logged here.
 *
 * A failure that may pass within seconds (no answer, a server error, the
 * per-second limit) is tried again here. Everything else that is not the
 * message's own fault — an exhausted quota, a refused key, an unverified
 * domain — is reported as not permanent, so `EmailOutboxService` tries later.
 * Every try of one message carries the same idempotency key, so a message
 * Resend had accepted without our hearing of it is not sent twice. Neither
 * the recipient nor the text is ever logged: the text can hold a sign-up or
 * password-reset link.
 */

import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
import { EmailChannelAdapter } from './emailChannelAdapter.js';
import { getModuleLogger } from '../../../logging/logger.js';

const log = getModuleLogger('notifications:email:resend');
const EMAILS_URL = 'https://api.resend.com/emails';
const MAX_ATTEMPTS = 3;
const REQUEST_TIMEOUT_MS = 5_000;
// Resend counts its request limit per second.
const RETRY_DELAY_MS = 1_000;
const HTTP_SERVER_ERROR = 500;
/** Refusals of this very message; the other 4xx are about key, domain or quota. */
const HTTP_MESSAGE_REFUSED = new Set([400, 409, 422]);
const PASSING_ERRORS = new Set([
  'rate_limit_exceeded',
  'concurrent_idempotent_requests',
]);
/** A wrong RESEND_FROM_ADDRESS is ours to correct, not the message's fault. */
const CONFIGURATION_ERROR = 'invalid_from_address';

export class ResendEmailProvider extends EmailChannelAdapter {
  #apiKey;

  #fromAddress;

  #fetchImpl;

  #retryDelayMs;

  constructor({
    apiKey,
    fromAddress,
    fetchImpl = fetch,
    retryDelayMs = RETRY_DELAY_MS,
  } = {}) {
    super();
    this.#apiKey = apiKey;
    this.#fromAddress = fromAddress;
    this.#fetchImpl = fetchImpl;
    this.#retryDelayMs = retryDelayMs;
  }

  get isConfigured() {
    return Boolean(this.#apiKey && this.#fromAddress);
  }

  get canDeliver() {
    return this.isConfigured;
  }

  /** @returns {Promise<{ messageId?: string, error?: string, reason?: string|number, mayPass?: boolean, isPermanent?: boolean }>} */
  async #attempt(message, idempotencyKey) {
    try {
      const response = await this.#fetchImpl(EMAILS_URL, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${this.#apiKey}`,
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        body: message,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
      const payload = await response.json().catch(() => ({}));
      if (response.ok) return { messageId: payload?.id };
      return {
        error: payload?.message ?? 'Resend returned an error.',
        reason: payload?.name ?? response.status,
        mayPass:
          response.status >= HTTP_SERVER_ERROR ||
          PASSING_ERRORS.has(payload?.name),
        isPermanent:
          HTTP_MESSAGE_REFUSED.has(response.status) &&
          !PASSING_ERRORS.has(payload?.name) &&
          payload?.name !== CONFIGURATION_ERROR,
      };
    } catch (err) {
      return {
        error: 'Failed to reach the Resend API.',
        reason: err.name,
        mayPass: true,
        isPermanent: false,
      };
    }
  }

  async send(
    { subject, body },
    recipientEmail,
    { idempotencyKey = randomUUID() } = {},
  ) {
    if (!this.isConfigured) {
      log.error(
        'The resend email provider is selected but RESEND_API_KEY/RESEND_FROM_ADDRESS is not configured.',
      );
      return {
        delivered: false,
        provider: 'resend',
        error: 'Resend is not configured (missing API key or from address).',
        reason: 'NOT_CONFIGURED',
        isPermanent: false,
      };
    }

    const message = JSON.stringify({
      from: this.#fromAddress,
      to: [recipientEmail],
      subject,
      text: body,
    });
    let result;
    /* eslint-disable no-await-in-loop -- each try depends on the one before */
    for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt += 1) {
      if (attempt > 1) await delay(this.#retryDelayMs);
      result = await this.#attempt(message, idempotencyKey);
      if (!result.error) {
        log.info({ messageId: result.messageId }, 'Resend accepted an email');
        return {
          delivered: true,
          provider: 'resend',
          messageId: result.messageId,
        };
      }
      log.error({ reason: result.reason, attempt }, 'Resend send failed');
      if (!result.mayPass) break;
    }
    /* eslint-enable no-await-in-loop */
    return {
      delivered: false,
      provider: 'resend',
      error: result.error,
      reason: result.reason,
      isPermanent: result.isPermanent,
    };
  }
}

export default ResendEmailProvider;
