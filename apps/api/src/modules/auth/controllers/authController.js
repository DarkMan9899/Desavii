/**
 * Auth module Controller.
 *
 * Implements BACKEND_ARCHITECTURE.md Ch.5: parse input -> build DTO ->
 * call Service -> shape response. Cookies live in `sessionCookies.js`.
 *
 * Phase 1.8: a login that still needs a second factor answers with
 * `next_step` and a challenge token instead of a session; no cookie is set.
 */

import { AuthenticationError } from '../../../errors/AppError.js';
import {
  toAuthResponseDto,
  toChallengeDto,
  toPrincipalDto,
  toRegistrationDto,
} from '../dto/authDto.js';
import {
  buildContext,
  buildSignInContext,
  clearSessionCookies,
  readRefreshToken,
  setRefreshCookie,
} from './sessionCookies.js';

export function createAuthController({
  authenticationService,
  registrationService,
  passwordResetService,
}) {
  return {
    /**
     * Phase 1.8 closure: no account and no session yet. The answer is the
     * same whether or not the address already has an account — see
     * `RegistrationService`.
     */
    async register(req, res, next) {
      try {
        const registration = await registrationService.request(
          req.validated.body,
        );
        res.set('Cache-Control', 'no-store');
        res.status(202).json({
          success: true,
          data: toRegistrationDto(registration),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async resendRegistrationEmail(req, res, next) {
      try {
        const { resend_token: resendToken, locale } = req.validated.body;
        await registrationService.resend({ resendToken, locale });
        res.status(200).json({
          success: true,
          data: { sent: true },
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async confirmRegistration(req, res, next) {
      try {
        const result = await authenticationService.confirmRegistration(
          req.validated.body,
          buildSignInContext(req),
        );
        setRefreshCookie(req, res, result.refreshToken);
        res.status(201).json({
          success: true,
          data: toAuthResponseDto(result),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async login(req, res, next) {
      try {
        const result = await authenticationService.login(
          req.validated.body,
          buildSignInContext(req),
        );
        if (result.challenge) {
          res.set('Cache-Control', 'no-store');
          res.status(200).json({
            success: true,
            data: toChallengeDto(result.challenge),
            meta: null,
            error: null,
          });
          return;
        }
        setRefreshCookie(req, res, result.refreshToken);
        res.status(200).json({
          success: true,
          data: toAuthResponseDto(result),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async refresh(req, res, next) {
      try {
        const refreshToken =
          req.validated.body.refresh_token || readRefreshToken(req);
        const result = await authenticationService.refresh(
          refreshToken,
          buildContext(req),
        );
        setRefreshCookie(req, res, result.refreshToken);
        res.status(200).json({
          success: true,
          data: {
            access_token: result.accessToken,
            refresh_token: result.refreshToken,
          },
          meta: null,
          error: null,
        });
      } catch (err) {
        // Phase 1.3: a refused refresh means the cookie's session is over —
        // drop both cookies so the browser stops retrying it on every load.
        if (err instanceof AuthenticationError) clearSessionCookies(req, res);
        next(err);
      }
    },

    /**
     * Phase 1.8 (TD-062): the refresh token alone authorizes ending its own
     * session, so a sign-out works after the access token expired and can be
     * retried once the network is back. With no credential at all there is
     * no session to end, and none is claimed to have been.
     */
    async logout(req, res, next) {
      try {
        const refreshToken = readRefreshToken(req);
        if (!refreshToken && !req.principal) throw new AuthenticationError();
        const result = await authenticationService.logout(refreshToken, {
          ...buildContext(req),
          sessionId: req.principal?.sessionId ?? null,
          userId: req.principal?.userId ?? null,
        });
        clearSessionCookies(req, res);
        res
          .status(200)
          .json({ success: true, data: result, meta: null, error: null });
      } catch (err) {
        next(err);
      }
    },

    async logoutAll(req, res, next) {
      try {
        const { revokedCount } = await authenticationService.logoutAll(
          req.principal.userId,
          buildContext(req),
        );
        clearSessionCookies(req, res);
        res.status(200).json({
          success: true,
          data: { revoked_count: revokedCount },
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    /**
     * Always 200 with the same body, whether or not `email` matched a
     * real account — see `PasswordResetService#requestPasswordReset`'s
     * own comment. The controller layer is exactly where an
     * account-enumeration leak would otherwise creep back in (e.g. a
     * well-meaning `if (!result.found) return 404` here would defeat the
     * Service's own care), so this stays a flat, unconditional response.
     */
    async requestPasswordReset(req, res, next) {
      try {
        await passwordResetService.requestPasswordReset(
          req.validated.body,
          buildContext(req),
        );
        res.status(200).json({
          success: true,
          data: {
            message:
              "If an account exists for that email, we've sent a password reset link.",
          },
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async resetPassword(req, res, next) {
      try {
        await passwordResetService.resetPassword(
          req.validated.body,
          buildContext(req),
        );
        res.status(200).json({
          success: true,
          data: { reset: true },
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async me(req, res, next) {
      try {
        const result = await authenticationService.getPrincipal(
          req.principal.userId,
        );
        res.status(200).json({
          success: true,
          data: toPrincipalDto(result),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createAuthController;
