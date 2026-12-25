/**
 * Two-factor authentication Controller (Phase 1.8): request -> Service ->
 * response only.
 *
 * Responses that carry a secret or recovery codes are the only time those
 * values leave the server, so they are marked as not storable.
 */

import {
  toAuthResponseDto,
  toEnrollmentDto,
  toTwoFactorStatusDto,
} from '../dto/authDto.js';
import {
  buildContext,
  buildSignInContext,
  setRefreshCookie,
} from './sessionCookies.js';

function sendData(res, data) {
  res.set('Cache-Control', 'no-store');
  res.status(200).json({ success: true, data, meta: null, error: null });
}

function toCredentials({ password, code, recovery_code: recoveryCode }) {
  return { password, code, recoveryCode };
}

export function createTwoFactorController({
  authenticationService,
  twoFactorLoginService,
  twoFactorSettingsService,
}) {
  return {
    async verifyLogin(req, res, next) {
      try {
        const {
          challenge_token: challengeToken,
          code,
          recovery_code: recoveryCode,
        } = req.validated.body;
        const result = await authenticationService.verifyTwoFactorLogin(
          { challengeToken, code, recoveryCode },
          buildSignInContext(req),
        );
        setRefreshCookie(req, res, result.refreshToken);
        sendData(res, {
          ...toAuthResponseDto(result),
          recovery_codes_remaining: result.recoveryCodesRemaining,
        });
      } catch (err) {
        next(err);
      }
    },

    async startEnrollment(req, res, next) {
      try {
        const { challenge_token: challengeToken, setup_code: setupCode } =
          req.validated.body;
        const enrollment = await twoFactorLoginService.getEnrollment(
          { challengeToken, setupCode },
          buildContext(req),
        );
        sendData(res, toEnrollmentDto(enrollment));
      } catch (err) {
        next(err);
      }
    },

    async confirmEnrollment(req, res, next) {
      try {
        const { challenge_token: challengeToken, code } = req.validated.body;
        const result = await authenticationService.confirmTwoFactorEnrollment(
          { challengeToken, code },
          buildSignInContext(req),
        );
        setRefreshCookie(req, res, result.refreshToken);
        sendData(res, {
          ...toAuthResponseDto(result),
          recovery_codes: result.recoveryCodes,
        });
      } catch (err) {
        next(err);
      }
    },

    async getStatus(req, res, next) {
      try {
        const status = await twoFactorSettingsService.getStatus(req.principal);
        sendData(res, toTwoFactorStatusDto(status));
      } catch (err) {
        next(err);
      }
    },

    async startSetup(req, res, next) {
      try {
        const setup = await twoFactorSettingsService.startSetup(
          req.principal,
          toCredentials(req.validated.body),
          buildContext(req),
        );
        sendData(res, {
          challenge_token: setup.token,
          expires_at: setup.expiresAt,
          ...toEnrollmentDto(setup),
        });
      } catch (err) {
        next(err);
      }
    },

    async confirmSetup(req, res, next) {
      try {
        const { challenge_token: challengeToken, code } = req.validated.body;
        const recoveryCodes = await twoFactorSettingsService.confirmSetup(
          req.principal,
          { challengeToken, code },
          buildContext(req),
        );
        sendData(res, { recovery_codes: recoveryCodes });
      } catch (err) {
        next(err);
      }
    },

    async regenerateRecoveryCodes(req, res, next) {
      try {
        const recoveryCodes =
          await twoFactorSettingsService.regenerateRecoveryCodes(
            req.principal,
            toCredentials(req.validated.body),
            buildContext(req),
          );
        sendData(res, { recovery_codes: recoveryCodes });
      } catch (err) {
        next(err);
      }
    },

    async disable(req, res, next) {
      try {
        await twoFactorSettingsService.disable(
          req.principal,
          toCredentials(req.validated.body),
          buildContext(req),
        );
        sendData(res, { disabled: true });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createTwoFactorController;
