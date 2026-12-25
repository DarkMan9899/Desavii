/**
 * Auth module route wiring (BACKEND_ARCHITECTURE.md §2: route wiring
 * only, no logic). `register*`/`login`/`refresh`/`password-reset/request`/
 * `password-reset/confirm` are public and rate-limited under
 * `sensitiveRateLimiter` (Sprint 5's tier reserved for exactly this:
 * "Login, password reset, coupon-redemption-class sensitive endpoints").
 * `logout-all`/`me` require authentication; `logout` accepts the session's
 * own refresh token instead (Phase 1.8, see `authController.logout`).
 *
 * Phase 1.8: the two-factor sign-in steps are public like `login` — their
 * challenge token is the authorization. Everything that manages the second
 * factor or the session list requires a full session, and every endpoint
 * that checks a password or a code uses `sensitiveRateLimiter`.
 *
 * Phase 1.8 closure: `register` only sends an email; `register/confirm`
 * creates the account and its session. `email-verification/*` is for
 * accounts that already exist and requires being signed in.
 */

import { Router } from 'express';
import { sensitiveRateLimiter } from '../../middleware/rateLimiter.js';
import { validate } from '../../validation/validate.js';
import {
  registerSchema,
  loginSchema,
  refreshSchema,
  requestPasswordResetSchema,
  resetPasswordSchema,
  resendRegistrationSchema,
  confirmRegistrationSchema,
  requestEmailVerificationSchema,
  confirmEmailVerificationSchema,
} from './validators/authValidators.js';
import {
  confirmEnrollmentSchema,
  reauthenticateSchema,
  sessionIdSchema,
  startEnrollmentSchema,
  startSetupSchema,
  verifyLoginSchema,
} from './validators/twoFactorValidators.js';

export default function createAuthRoutes({
  authController,
  twoFactorController,
  sessionController,
  emailVerificationController,
  guards,
}) {
  const router = Router();
  const { requireAuth } = guards;

  router.post(
    '/register',
    sensitiveRateLimiter,
    validate(registerSchema),
    authController.register,
  );
  router.post(
    '/register/resend',
    sensitiveRateLimiter,
    validate(resendRegistrationSchema),
    authController.resendRegistrationEmail,
  );
  router.post(
    '/register/confirm',
    sensitiveRateLimiter,
    validate(confirmRegistrationSchema),
    authController.confirmRegistration,
  );
  router.post(
    '/email-verification/request',
    requireAuth,
    sensitiveRateLimiter,
    validate(requestEmailVerificationSchema),
    emailVerificationController.request,
  );
  router.post(
    '/email-verification/confirm',
    requireAuth,
    sensitiveRateLimiter,
    validate(confirmEmailVerificationSchema),
    emailVerificationController.confirm,
  );
  router.post(
    '/login',
    sensitiveRateLimiter,
    validate(loginSchema),
    authController.login,
  );
  router.post(
    '/refresh',
    sensitiveRateLimiter,
    validate(refreshSchema),
    authController.refresh,
  );
  // Public, unauthenticated — same `sensitiveRateLimiter` tier this
  // file's own header comment already names "password reset" under.
  router.post(
    '/password-reset/request',
    sensitiveRateLimiter,
    validate(requestPasswordResetSchema),
    authController.requestPasswordReset,
  );
  router.post(
    '/password-reset/confirm',
    sensitiveRateLimiter,
    validate(resetPasswordSchema),
    authController.resetPassword,
  );
  router.post(
    '/two-factor/verify',
    sensitiveRateLimiter,
    validate(verifyLoginSchema),
    twoFactorController.verifyLogin,
  );
  router.post(
    '/two-factor/enrollment/start',
    sensitiveRateLimiter,
    validate(startEnrollmentSchema),
    twoFactorController.startEnrollment,
  );
  router.post(
    '/two-factor/enrollment/confirm',
    sensitiveRateLimiter,
    validate(confirmEnrollmentSchema),
    twoFactorController.confirmEnrollment,
  );
  router.get('/two-factor', requireAuth, twoFactorController.getStatus);
  router.post(
    '/two-factor/setup',
    requireAuth,
    sensitiveRateLimiter,
    validate(startSetupSchema),
    twoFactorController.startSetup,
  );
  router.post(
    '/two-factor/setup/confirm',
    requireAuth,
    sensitiveRateLimiter,
    validate(confirmEnrollmentSchema),
    twoFactorController.confirmSetup,
  );
  router.post(
    '/two-factor/recovery-codes',
    requireAuth,
    sensitiveRateLimiter,
    validate(reauthenticateSchema),
    twoFactorController.regenerateRecoveryCodes,
  );
  router.post(
    '/two-factor/disable',
    requireAuth,
    sensitiveRateLimiter,
    validate(reauthenticateSchema),
    twoFactorController.disable,
  );
  router.get('/sessions', requireAuth, sessionController.list);
  router.delete(
    '/sessions/:id',
    requireAuth,
    validate(sessionIdSchema),
    sessionController.end,
  );
  router.post('/logout', authController.logout);
  router.post('/logout-all', requireAuth, authController.logoutAll);
  router.get('/me', requireAuth, authController.me);

  return router;
}
