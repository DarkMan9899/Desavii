/**
 * Rejects a signed-in account whose email address is not verified (owner
 * decision, Phase 1.8 closure). Used where someone commits to something —
 * booking, applying as a partner — and must be reachable. Everything else,
 * including signing in, stays open to accounts created before verification
 * was required.
 *
 * Runs after `requireAuth`. `isEmailVerified` is read from the database on
 * every request (`authenticate.js`), so it takes effect at once.
 */

import { AuthorizationError } from '../errors/AppError.js';

export default function requireVerifiedEmail(req, res, next) {
  if (!req.principal.isEmailVerified) {
    next(
      new AuthorizationError(
        'Verify your email address first.',
        'EMAIL_NOT_VERIFIED',
      ),
    );
    return;
  }
  next();
}
