/**
 * TwoFactorChallengeService — the restricted authorization a caller holds
 * between proving the password and getting a session (or, when signed in,
 * between re-authenticating and confirming a new authenticator).
 *
 * A challenge is a random token, stored only as a hash. It names one
 * account and one purpose, expires within minutes, allows a few attempts
 * and can succeed once. It is not a session: no route accepts it except
 * the two-factor step it was issued for.
 *
 * An unknown, expired, already used or wrong-purpose token gets the same
 * answer, and the caller starts again from the password.
 */

import {
  createSecretToken,
  hashSecretToken,
} from '../../../core/domain/secretToken.js';
import { attemptsExceeded, challengeExpired } from './twoFactorErrors.js';

export const CHALLENGE_PURPOSE = Object.freeze({
  LOGIN_VERIFY: 'LOGIN_VERIFY',
  LOGIN_ENROLL: 'LOGIN_ENROLL',
  SETUP: 'SETUP',
  REPLACE: 'REPLACE',
});

const MAX_ATTEMPTS = 5;
const MS_PER_MINUTE = 60_000;
// Entering a code takes seconds; enrolling may include installing an app.
const LIFETIME_MINUTES = Object.freeze({
  [CHALLENGE_PURPOSE.LOGIN_VERIFY]: 5,
  [CHALLENGE_PURPOSE.LOGIN_ENROLL]: 15,
  [CHALLENGE_PURPOSE.SETUP]: 15,
  [CHALLENGE_PURPOSE.REPLACE]: 15,
});

export class TwoFactorChallengeService {
  #challengeRepository;

  #runInTransaction;

  constructor({ challengeRepository, runInTransaction }) {
    this.#challengeRepository = challengeRepository;
    this.#runInTransaction = runInTransaction;
  }

  /** @returns {Promise<{ token: string, expiresAt: Date }>} */
  async issue({ userId, purpose, sessionId = null, secretEncrypted = null }) {
    const { token, tokenHash } = createSecretToken();
    const createdAt = new Date();
    const expiresAt = new Date(
      createdAt.getTime() + LIFETIME_MINUTES[purpose] * MS_PER_MINUTE,
    );
    await this.#challengeRepository.deleteFinishedForUser(userId, createdAt);
    await this.#challengeRepository.create({
      tokenHash,
      userId,
      purpose,
      sessionId,
      secretEncrypted,
      expiresAt,
      createdAt,
    });
    return { token, expiresAt };
  }

  async #lockOpen(token, purposes, connection) {
    const challenge = await this.#challengeRepository.lockByTokenHash(
      hashSecretToken(token),
      connection,
    );
    const isOpen =
      challenge &&
      purposes.includes(challenge.purpose) &&
      !challenge.consumedAt &&
      challenge.expiresAt.getTime() > Date.now();
    return isOpen ? challenge : null;
  }

  /**
   * Checks one presented code against an open challenge.
   * `check(challenge, connection)` returns `{ value }` when it is right or
   * `{ error, isWrongCode }`. The challenge row stays locked meanwhile, so
   * two answers at the same moment cannot both succeed. A refusal is
   * returned out of the transaction and thrown afterwards: the counted
   * attempt must be saved.
   */
  async #check(token, purposes, check, { isFinalStep }) {
    const outcome = await this.#runInTransaction(async (connection) => {
      const challenge = await this.#lockOpen(token, purposes, connection);
      if (!challenge) return { error: challengeExpired() };
      const result = await check(challenge, connection);
      if (!result.error) {
        if (isFinalStep) {
          await this.#challengeRepository.consume(
            challenge.id,
            new Date(),
            connection,
          );
        }
        return result;
      }
      if (!result.isWrongCode) return result;
      await this.#challengeRepository.recordAttempt(challenge.id, connection);
      if (challenge.attempts + 1 < MAX_ATTEMPTS) return result;
      await this.#challengeRepository.consume(
        challenge.id,
        new Date(),
        connection,
      );
      return { error: attemptsExceeded() };
    });
    if (outcome.error) throw outcome.error;
    return outcome.value;
  }

  /** The step's own code: a right one uses the challenge up. */
  async answer(token, purposes, check) {
    return this.#check(token, purposes, check, { isFinalStep: true });
  }

  /** A code asked for on the way: a right one leaves the challenge open. */
  async advance(token, purposes, check) {
    return this.#check(token, purposes, check, { isFinalStep: false });
  }

  async setSecret(challengeId, secretEncrypted, connection) {
    await this.#challengeRepository.setSecret(
      challengeId,
      secretEncrypted,
      connection,
    );
  }

  /** Cancels the account's open steps, e.g. after its password changed. */
  async cancelAllForUser(userId, options, connection) {
    await this.#challengeRepository.deleteAllForUser(
      userId,
      options,
      connection,
    );
  }
}

export default TwoFactorChallengeService;
