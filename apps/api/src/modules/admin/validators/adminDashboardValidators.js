/** Admin dashboard Zod validators: the period the page asks about. */

import { z } from 'zod';
import { dashboardPeriodQuery } from '../../../validation/dashboardPeriodQuery.js';

export const dashboardQuerySchema = z.object({
  params: z.object({}).passthrough(),
  query: dashboardPeriodQuery,
  body: z.any(),
});

export default dashboardQuerySchema;
