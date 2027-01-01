/** Partner dashboard controller: request -> Service -> response. */

import readRequestLocale from '../../../middleware/requestLocale.js';
import { toPartnerDashboardResponse } from '../dto/partnerDashboardDto.js';

export function createPartnerDashboardController(partnerDashboardService) {
  return {
    async getDashboard(req, res, next) {
      try {
        const dashboard = await partnerDashboardService.getDashboard(
          req.principal,
          req.validated.params.id,
          req.validated.query,
          readRequestLocale(req),
        );
        res.status(200).json({
          success: true,
          data: toPartnerDashboardResponse(dashboard),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createPartnerDashboardController;
