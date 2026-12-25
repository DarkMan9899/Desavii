/**
 * Controller of the signed-in email-verification endpoints (Phase 1.8
 * closure): parse input -> call Service -> shape response.
 */

import { buildContext } from './sessionCookies.js';

function sendData(res, data) {
  res.status(200).json({ success: true, data, meta: null, error: null });
}

export function createEmailVerificationController(emailVerificationService) {
  return {
    async request(req, res, next) {
      try {
        const { isVerified } = await emailVerificationService.request(
          req.principal.userId,
          req.validated.body.locale,
        );
        sendData(res, { is_verified: isVerified });
      } catch (err) {
        next(err);
      }
    },

    async confirm(req, res, next) {
      try {
        await emailVerificationService.confirm(
          req.principal.userId,
          req.validated.body.token,
          buildContext(req),
        );
        sendData(res, { is_verified: true });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createEmailVerificationController;
