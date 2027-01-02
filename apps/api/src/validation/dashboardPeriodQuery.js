/** The period a dashboard is asked about — shared by every dashboard endpoint. */

import { z } from 'zod';
import { isoDateSchema } from './isoDate.js';
import {
  DASHBOARD_RANGES,
  MAX_CUSTOM_RANGE_DAYS,
  countDays,
} from '../core/domain/dashboardPeriod.js';

export const dashboardPeriodQuery = z
  .object({
    range: z.enum(Object.values(DASHBOARD_RANGES)).optional(),
    from: isoDateSchema.optional(),
    to: isoDateSchema.optional(),
  })
  .superRefine(({ range, from, to }, context) => {
    if (range !== DASHBOARD_RANGES.CUSTOM) return;
    if (!from || !to) {
      context.addIssue({
        code: 'custom',
        path: [from ? 'to' : 'from'],
        message: 'A custom period needs both dates.',
      });
      return;
    }
    if (from > to) {
      context.addIssue({
        code: 'custom',
        path: ['to'],
        message: 'The last day cannot be before the first.',
      });
    } else if (countDays(from, to) > MAX_CUSTOM_RANGE_DAYS) {
      context.addIssue({
        code: 'custom',
        path: ['from'],
        message: `A period can cover at most ${MAX_CUSTOM_RANGE_DAYS} days.`,
      });
    }
  });

export default dashboardPeriodQuery;
