/** The moderation overview's Controller: parse input, call the Service, shape the response. */

import readRequestLocale from '../../../middleware/requestLocale.js';
import {
  toDecisionSummaryResponse,
  toModerationDecisionResponse,
  toModerationQueuesResponse,
} from '../dto/moderationDto.js';

export function createModerationController(moderationService) {
  return {
    async getQueues(req, res, next) {
      try {
        const queues = await moderationService.getQueues(req.principal);
        res.status(200).json({
          success: true,
          data: toModerationQueuesResponse(queues),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async listDecisions(req, res, next) {
      try {
        const { cursor, limit, ...filters } = req.validated.query;
        const { rows, meta } = await moderationService.listDecisions(
          req.principal,
          filters,
          { cursor, limit, languageCode: readRequestLocale(req) },
        );
        res.status(200).json({
          success: true,
          data: rows.map(toModerationDecisionResponse),
          meta,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },

    async getDecisionSummary(req, res, next) {
      try {
        const summary = await moderationService.getDecisionSummary(
          req.principal,
          req.validated.query,
        );
        res.status(200).json({
          success: true,
          data: toDecisionSummaryResponse(summary),
          meta: null,
          error: null,
        });
      } catch (err) {
        next(err);
      }
    },
  };
}

export default createModerationController;
