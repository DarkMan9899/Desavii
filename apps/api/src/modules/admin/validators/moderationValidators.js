/** Zod validators of the moderation overview: query strings only. */

import { z } from 'zod';
import { isoDateSchema } from '../../../validation/isoDate.js';
import { MODERATION_SUBJECTS } from '../services/moderationService.js';

const DECISIONS = ['APPROVED', 'REJECTED', 'NEEDS_CHANGES', 'FLAGGED'];

export const listDecisionsQuerySchema = z.object({
  params: z.object({}).passthrough(),
  query: z
    .object({
      subject: z.enum(Object.values(MODERATION_SUBJECTS)).optional(),
      targetId: z.coerce.number().int().positive().optional(),
      decision: z.enum(DECISIONS).optional(),
      isOwn: z
        .enum(['true', 'false'])
        .optional()
        .transform((value) => value === 'true'),
      // Business days (Asia/Yerevan), both included.
      dateFrom: isoDateSchema.optional(),
      dateTo: isoDateSchema.optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().positive().max(100).optional(),
    })
    // Ids repeat between subjects: review 5 and listing 5 are unrelated.
    .refine(({ targetId, subject }) => !targetId || Boolean(subject), {
      message: 'A record can only be named together with its subject.',
      path: ['subject'],
    }),
  body: z.any(),
});

export default listDecisionsQuerySchema;
