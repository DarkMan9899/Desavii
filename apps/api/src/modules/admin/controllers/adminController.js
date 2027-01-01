/**
 * Admin module Controller (BACKEND_ARCHITECTURE.md Ch.5: parse input ->
 * call Service -> shape response).
 */

import { toDashboardResponse } from '../dto/adminDto.js';

export function createAdminController(adminService) {
  return {
    async getDashboard(req, res, next) {
      try {
        const { range, from, to } = req.validated.query;
        const dashboard = await adminService.getDashboard(req.principal, {
          range,
          from,
          to,
        });
        res.status(200).json({
          success: true,
          data: toDashboardResponse(dashboard),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createAdminController;
