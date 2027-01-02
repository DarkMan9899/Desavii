/** Company schedule controller: request -> Service -> response. */

import readRequestLocale from '../../../middleware/requestLocale.js';
import {
  toBookingChangeResponse,
  toScheduleResponse,
} from '../dto/partnerScheduleDto.js';

export function createPartnerScheduleController(partnerScheduleService) {
  return {
    async getDay(req, res, next) {
      try {
        const schedule = await partnerScheduleService.getDay(
          req.principal,
          req.validated.params.id,
          req.validated.query,
          readRequestLocale(req),
        );
        res.status(200).json({
          success: true,
          data: toScheduleResponse(schedule),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async getChanges(req, res, next) {
      try {
        const changes = await partnerScheduleService.getChanges(
          req.principal,
          req.validated.params.id,
          readRequestLocale(req),
        );
        res.status(200).json({
          success: true,
          data: changes.map(toBookingChangeResponse),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createPartnerScheduleController;
