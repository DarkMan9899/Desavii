/**
 * EmailSendLimiter — how many account emails one address may be sent
 * (Phase 1.8 closure). Without it, anyone could use the public registration
 * or password-reset form to flood a stranger's mailbox. The count depends on
 * the address alone, never on whether it has an account, so reaching it
 * reveals nothing.
 *
 * Each `purpose` has its own count: registering a stranger's address again
 * and again must not keep its owner from resetting their password.
 *
 * A Redis outage fails open, like `LoginAttemptTracker`: the per-client
 * `sensitiveRateLimiter` still applies.
 */

import {
  getRedisClient,
  REDIS_KEY_PREFIXES,
} from '../../../infrastructure/cache/redisClient.js';

const MAX_EMAILS = 5;
const WINDOW_SECONDS = 60 * 60;

export const EMAIL_PURPOSE = Object.freeze({
  VERIFICATION: 'account_emails',
  PASSWORD_RESET: 'password_reset_emails',
});

export class EmailSendLimiter {
  #purpose;

  #redis;

  constructor({ purpose, redis = getRedisClient() }) {
    this.#purpose = purpose;
    this.#redis = redis;
  }

  /** Counts one email. @returns {Promise<boolean>} whether it may be sent */
  async allow(normalizedEmail) {
    try {
      const key = `${REDIS_KEY_PREFIXES.SESSION}${this.#purpose}:${normalizedEmail}`;
      const count = await this.#redis.incr(key);
      if (count === 1) await this.#redis.expire(key, WINDOW_SECONDS);
      return count <= MAX_EMAILS;
    } catch {
      return true;
    }
  }
}

export default EmailSendLimiter;
