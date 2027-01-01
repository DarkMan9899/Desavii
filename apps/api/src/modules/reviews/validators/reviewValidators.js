/**
 * Reviews module Zod validators (Layer 2, BACKEND_ARCHITECTURE.md §10) —
 * structural/format validation only. Booking ownership/status and the
 * one-review-per-booking rule are Layer 3 (database-dependent) concerns
 * and live in `ReviewService`, never here.
 */

import { z } from 'zod';
import { SORT_ORDERS } from '../../../infrastructure/database/pagination.js';
import { seenUpdatedAtSchema } from '../../../validation/seenUpdatedAt.js';

const passthroughQuery = z.object({}).passthrough();
const passthroughParams = z.object({}).passthrough();

export const submitReviewSchema = z.object({
  params: passthroughParams,
  query: passthroughQuery,
  body: z.object({
    bookingId: z.coerce.number().int().positive(),
    rating: z.coerce.number().int().min(1).max(5),
    title: z.string().trim().max(255).optional(),
    content: z.string().trim().max(4000).optional(),
  }),
});

export const listReviewsQuerySchema = z.object({
  params: passthroughParams,
  query: z.object({
    listingId: z.coerce.number().int().positive(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
  body: z.any(),
});

export const REVIEW_REPLY_STATUSES = Object.freeze({
  AWAITING: 'awaiting',
  REPLIED: 'replied',
});

export const listOwnReviewsSchema = z.object({
  params: passthroughParams,
  query: z.object({
    cursor: z.string().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
  body: z.any(),
});

export const listCompanyReviewsSchema = z.object({
  params: passthroughParams,
  query: z.object({
    partnerId: z.coerce.number().int().positive(),
    listingId: z.coerce.number().int().positive().optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    replyStatus: z.enum(Object.values(REVIEW_REPLY_STATUSES)).optional(),
    sort: z.enum(SORT_ORDERS).optional(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
  body: z.any(),
});

export const bookingIdParamsSchema = z.object({
  params: z.object({ bookingId: z.coerce.number().int().positive() }),
  query: passthroughQuery,
  body: z.any(),
});

// P1.5 (Master Roadmap) — Review Trust & Safety.

export const reviewIdParamsSchema = z.object({
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: passthroughQuery,
  body: z.any(),
});

// `z.coerce.boolean()` is a footgun for a query string: it calls
// `Boolean(value)`, and `Boolean('false')` is `true` (any non-empty
// string is truthy) — `?hasReports=false` would otherwise silently
// mean "true". Only the literal strings 'true'/'false' are accepted.
const queryFlag = z
  .enum(['true', 'false'])
  .optional()
  .transform((value) => (value === undefined ? undefined : value === 'true'));

export const listReviewsAdminQuerySchema = z.object({
  params: passthroughParams,
  query: z.object({
    moderationStatus: z
      .enum(['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED'])
      .optional(),
    hasReports: queryFlag,
    hasOpenReports: queryFlag,
    // The review's words, the listing's title or the company's name.
    keyword: z.string().trim().min(1).max(180).optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    listingId: z.coerce.number().int().positive().optional(),
    partnerId: z.coerce.number().int().positive().optional(),
    sort: z.enum(SORT_ORDERS).optional(),
    cursor: z.string().optional(),
    limit: z.coerce.number().int().positive().max(100).optional(),
  }),
  body: z.any(),
});

export const updateReviewModerationStatusSchema = z.object({
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: passthroughQuery,
  body: z.object({
    status: z.enum(['PENDING', 'APPROVED', 'REJECTED', 'FLAGGED']),
    notes: z.string().trim().max(500).optional(),
    seenUpdatedAt: seenUpdatedAtSchema,
  }),
});

const REPORT_REASON_CODES = ['SPAM', 'ABUSIVE', 'OFF_TOPIC', 'FAKE', 'OTHER'];

export const reportReviewSchema = z.object({
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: passthroughQuery,
  body: z.object({
    reasonCode: z.enum(REPORT_REASON_CODES),
    details: z.string().trim().max(1000).optional(),
  }),
});

// P1.5 (Master Roadmap) — a partner's reply to a review.
export const replyToReviewSchema = z.object({
  params: z.object({ id: z.coerce.number().int().positive() }),
  query: passthroughQuery,
  body: z.object({
    response: z.string().trim().min(1).max(2000),
  }),
});
