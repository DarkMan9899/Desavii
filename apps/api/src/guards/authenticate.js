/**
 * Authentication (populate-only) middleware.
 *
 * Implements `BACKEND_ARCHITECTURE.md` §11's fixed middleware order:
 * runs globally, right after request context and before rate limiting,
 * on every request — but never rejects. It only resolves and attaches
 * `req.principal` when a valid `Authorization: Bearer` token is present;
 * a missing/invalid token simply leaves `req.principal` undefined, so
 * public routes are unaffected. `requireAuth.js` is what actually
 * rejects an unauthenticated request on protected routes.
 *
 * The access token proves WHO is calling and from WHICH session
 * (signature/expiry via the shared `core/domain/tokenService.js`).
 * Whether that still counts is read from the database on every request,
 * in one lookup and without a cache, so nothing outlives its withdrawal:
 *
 * - the session is live — signing out or revoking it stops a copied access
 *   token at once (Phase 1.8, TD-061);
 * - the session has not reached its absolute limit, which depends on the
 *   roles the account holds now (`sessionLifetime.js`, TD-102);
 * - the account is not suspended or banned;
 * - the session passed the second factor, if the account needs one now
 *   (Phase 1.8, D07). This is the one place that enforces it for every
 *   route and workspace, so no route can forget it;
 * - `roles` are the account's CURRENT global roles, never the ones frozen
 *   into the token (Phase 1.7, owner decision).
 *
 * A token without a session id (issued before Phase 1.8) is not accepted;
 * the client renews it with its refresh token like an expired one.
 */

import { isSessionOver } from '../core/domain/sessionLifetime.js';
import { verifyAccessToken } from '../core/domain/tokenService.js';
import {
  hasSatisfiedTwoFactor,
  isAccountBlocked,
} from '../core/domain/twoFactorPolicy.js';

const BEARER_PREFIX = 'Bearer ';

/** @returns {object|null} the verified token payload, or `null` for a missing/invalid token. */
function readVerifiedPayload(req) {
  const header = req.headers.authorization;
  if (typeof header !== 'string' || !header.startsWith(BEARER_PREFIX)) {
    return null;
  }
  try {
    return verifyAccessToken(header.slice(BEARER_PREFIX.length).trim());
  } catch {
    // Invalid/expired token on a request that may hit a public route —
    // never reject here; requireAuth.js handles rejection where needed.
    return null;
  }
}

function isAuthorized(access) {
  return (
    access !== null &&
    access.revokedAt === null &&
    !isSessionOver(access) &&
    !isAccountBlocked(access.statusCode) &&
    hasSatisfiedTwoFactor(access)
  );
}

/**
 * @param {object} deps
 * @param {(sessionId: string, userId: number) => Promise<object|null>} deps.loadSessionAccess -
 *   the session's current state (`MySqlUserSessionRepository#findAccess`).
 */
export function createAuthenticate({ loadSessionAccess }) {
  return async function authenticate(req, res, next) {
    const payload = readVerifiedPayload(req);
    if (!payload?.sid) {
      next();
      return;
    }
    try {
      const access = await loadSessionAccess(payload.sid, payload.sub);
      if (isAuthorized(access)) {
        req.principal = {
          userId: payload.sub,
          sessionId: payload.sid,
          roles: access.roleCodes,
          isEmailVerified: access.isEmailVerified,
          partnerId: payload.partnerId ?? null,
        };
      }
      next();
    } catch (err) {
      next(err);
    }
  };
}

export default createAuthenticate;
