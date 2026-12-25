/** Session list Controller (Phase 1.8): request -> Service -> response only. */

import { toSessionDto } from '../dto/authDto.js';
import { buildContext } from './sessionCookies.js';

export function createSessionController(sessionService) {
  return {
    async list(req, res, next) {
      try {
        const sessions = await sessionService.listOwn(req.principal);
        res.status(200).json({
          success: true,
          data: sessions.map(toSessionDto),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async end(req, res, next) {
      try {
        await sessionService.endOwn(
          req.principal,
          req.validated.params.id,
          buildContext(req),
        );
        res.status(200).json({
          success: true,
          data: { ended: true },
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createSessionController;
