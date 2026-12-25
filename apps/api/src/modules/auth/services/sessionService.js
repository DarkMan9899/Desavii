/**
 * SessionService — the server side of "signed in" (Phase 1.8, TD-061).
 *
 * A session is one sign-in on one device. Its id is the refresh-token
 * family id and travels in the access token as `sid`; `authenticate`
 * checks the row on every request, so ending a session here stops its
 * access token and its refresh token at once.
 *
 * The session row is ended before the refresh tokens: the row alone is
 * already decisive for both, so a failure in between never leaves a
 * session usable. Ending all of an account's sessions also cancels its
 * half-finished sign-ins, which rest on the password as it was.
 *
 * Also used by the Users module (password change, account suspension)
 * through this public interface.
 */

import { SESSION_END_REASON } from '../../../core/domain/sessionEndReason.js';
import { isSessionOver } from '../../../core/domain/sessionLifetime.js';
import { NotFoundError } from '../../../errors/AppError.js';
import { CHALLENGE_PURPOSE } from './twoFactorChallengeService.js';

const SIGN_IN_PURPOSES = [
  CHALLENGE_PURPOSE.LOGIN_VERIFY,
  CHALLENGE_PURPOSE.LOGIN_ENROLL,
];

export class SessionService {
  #sessionRepository;

  #refreshTokenRepository;

  #challengeRepository;

  #auditLogger;

  constructor({
    sessionRepository,
    refreshTokenRepository,
    challengeRepository,
    auditLogger,
  }) {
    this.#sessionRepository = sessionRepository;
    this.#refreshTokenRepository = refreshTokenRepository;
    this.#challengeRepository = challengeRepository;
    this.#auditLogger = auditLogger;
  }

  async open(session) {
    await this.#sessionRepository.create(session);
  }

  /**
   * @param {string} sessionId
   * @param {string[]} roleCodes - its account's current global roles
   * @returns {Promise<object|null>} the session, unless it ended or its time is up
   */
  async findLive(sessionId, roleCodes) {
    const session = await this.#sessionRepository.findById(sessionId);
    if (!session || session.revokedAt) return null;
    return isSessionOver({ ...session, roleCodes }) ? null : session;
  }

  async recordUse(sessionId, expiresAt) {
    await this.#sessionRepository.touch(sessionId, {
      lastUsedAt: new Date(),
      expiresAt,
    });
  }

  async markTwoFactorVerified(sessionId, connection) {
    await this.#sessionRepository.markTwoFactorVerified(
      sessionId,
      new Date(),
      connection,
    );
  }

  /** @returns {Promise<boolean>} whether the session was still live */
  async end(sessionId, reason, connection) {
    const wasLive = await this.#sessionRepository.revoke(
      sessionId,
      { revokedAt: new Date(), reason },
      connection,
    );
    await this.#refreshTokenRepository.revokeFamily(sessionId, connection);
    return wasLive;
  }

  /** @returns {Promise<number>} how many live sessions ended */
  async endAllForUser(
    userId,
    reason,
    { exceptSessionId = null, connection } = {},
  ) {
    const endedIds = await this.#sessionRepository.revokeAllForUser(
      userId,
      { revokedAt: new Date(), reason, exceptSessionId },
      connection,
    );
    await this.#refreshTokenRepository.revokeAllForUser(
      userId,
      { exceptFamilyId: exceptSessionId },
      connection,
    );
    await this.#challengeRepository.deleteAllForUser(
      userId,
      { purposes: SIGN_IN_PURPOSES },
      connection,
    );
    return endedIds.length;
  }

  /** The caller's own live sessions; `isCurrent` marks the one asking. */
  async listOwn(principal) {
    const sessions = await this.#sessionRepository.listLiveForUser(
      principal.userId,
      new Date(),
    );
    return sessions
      .filter(
        (session) => !isSessionOver({ ...session, roleCodes: principal.roles }),
      )
      .map((session) => ({
        ...session,
        isCurrent: session.id === principal.sessionId,
      }));
  }

  /**
   * Ends one of the caller's own sessions. Another account's session is
   * reported exactly like one that does not exist.
   */
  async endOwn(principal, sessionId, context = {}) {
    const session = await this.findLive(sessionId, principal.roles);
    if (!session || session.userId !== principal.userId) {
      throw new NotFoundError('Session not found.', 'SESSION_NOT_FOUND');
    }
    await this.end(sessionId, SESSION_END_REASON.ENDED_BY_OWNER);
    await this.#auditLogger.record({
      actorId: principal.userId,
      action: 'auth.session_ended',
      targetType: 'user',
      targetId: principal.userId,
      afterSnapshot: { sessionId },
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      requestId: context.requestId,
    });
  }
}

export default SessionService;
