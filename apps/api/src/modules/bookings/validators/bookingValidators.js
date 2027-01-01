/**
 * Bookings module Zod validators (Layer 2, BACKEND_ARCHITECTURE.md §10) —
 * structural/format validation only. Hold ownership/expiry, listing/
 * unit-type/currency consistency across items, and pricing completeness
 * are Layer 3 (database-dependent) concerns and live in `BookingService`,
 * never here.
 */

import { z } from 'zod';
import { SORT_ORDERS } from '../../../infrastructure/database/pagination.js';
import { BOOKING_STATUSES } from '../../../core/domain/bookingStatusTransitions.js';
import { CUSTOMER_BOOKING_GROUP_VALUES } from '../../../core/domain/customerBookingGroups.js';
import { BOOKING_REFUND_STATUSES } from '../../../core/domain/bookingRefundStatuses.js';
import { isoDateSchema } from '../../../validation/isoDate.js';
import { SMALLINT_UNSIGNED_MAX } from '../../../validation/sqlIntegerBounds.js';
import { EXPECTED_AMOUNT_PATTERN } from '../../../core/domain/bookingQuote.js';
import {
  MAX_PREORDER_LINES,
  MAX_PREORDER_QUANTITY,
} from '../../../core/domain/restaurantPreorder.js';
import {
  MAX_CATALOG_QUANTITY,
  MAX_CATALOG_SELECTION_LINES,
} from '../../../core/domain/listingCatalog.js';

// Structural only; whether it is a configured currency is checked against
// `currencies` in `BookingService#createBooking` (UNKNOWN_CURRENCY).
const CURRENCY_CODE_PATTERN = /^[A-Z]{3}$/;

const passthroughQuery = z.object({}).passthrough();
const passthroughParams = z.object({}).passthrough();
const idParams = z.object({ id: z.coerce.number().int().positive() });

const guestSchema = z.object({
  fullName: z.string().trim().min(1).max(255),
  documentNumber: z.string().trim().max(100).optional(),
});

// Phase B5 optional extras: catalog item ids and quantities only — title,
// pricing basis, multiplier and price come from the listing's catalog and
// the held booking item server-side. The per-item business limit is the
// partner's own `max_quantity_per_booking`; this is the technical ceiling.
const extraSelectionSchema = z.object({
  catalogItemId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(MAX_CATALOG_QUANTITY),
});

// Restaurant menu pre-order: dish ids and portions only — every title and
// price is read from the restaurant's own menu server-side.
const menuSelectionSchema = z.object({
  menuItemId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().min(1).max(MAX_PREORDER_QUANTITY),
});

const bookingItemInputSchema = z
  .object({
    holdIds: z
      .array(z.coerce.number().int().positive())
      .min(1)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: 'holdIds must not contain duplicates.',
      }),
    guests: z.array(guestSchema).default([]),
    // P2.2B: optional so existing callers submitting no guest count at all
    // stay compatible (BookingService#resolveItem only enforces the
    // max_guests x quantity cap when this is present). Structural
    // validation only — `guestCount` positive integer; whether it's
    // actually within capacity is a Layer 3 (database-dependent) concern,
    // same split this file's own header comment documents.
    //
    // Step L6.2H2B: capped at the `booking_items.guest_count` SMALLINT UNSIGNED
    // storage ceiling (overflow protection, not a product maximum). Required
    // for a restaurant reservation — enforced in BookingService#resolveItem
    // (PARTY_SIZE_REQUIRED), since only the consumed hold knows the unit type.
    guestCount: z.coerce
      .number()
      .int()
      .positive()
      .max(SMALLINT_UNSIGNED_MAX)
      .optional(),
    // Step L6.2H4: the item quote the customer accepted (the hold's server
    // quote, echoed back) — compared with the current price, never charged.
    // Strings only, in the exact canonical form the server emits, so no
    // number/exponent/float form can be coerced into a match.
    expectedTotalAmount: z.string().regex(EXPECTED_AMOUNT_PATTERN, {
      message:
        'expectedTotalAmount must be a decimal string with exactly two decimals.',
    }),
    expectedCurrency: z.string().regex(CURRENCY_CODE_PATTERN, {
      message: 'expectedCurrency must be a 3-letter currency code.',
    }),
    menuSelections: z
      .array(menuSelectionSchema)
      .min(1)
      .max(MAX_PREORDER_LINES)
      .refine(
        (lines) =>
          new Set(lines.map((line) => line.menuItemId)).size === lines.length,
        { message: 'menuSelections must not repeat a menuItemId.' },
      )
      .optional(),
    // The menu subtotal the customer saw — refused if the menu changed since.
    expectedMenuSubtotalAmount: z
      .string()
      .regex(EXPECTED_AMOUNT_PATTERN, {
        message:
          'expectedMenuSubtotalAmount must be a decimal string with exactly two decimals.',
      })
      .optional(),
    expectedMenuCurrency: z
      .string()
      .regex(CURRENCY_CODE_PATTERN, {
        message: 'expectedMenuCurrency must be a 3-letter currency code.',
      })
      .optional(),
    extraSelections: z
      .array(extraSelectionSchema)
      .min(1)
      .max(MAX_CATALOG_SELECTION_LINES)
      .refine(
        (lines) =>
          new Set(lines.map((line) => line.catalogItemId)).size ===
          lines.length,
        { message: 'extraSelections must not repeat a catalogItemId.' },
      )
      .optional(),
    // The extras subtotal the customer saw — refused if a price changed since.
    expectedExtrasSubtotalAmount: z
      .string()
      .regex(EXPECTED_AMOUNT_PATTERN, {
        message:
          'expectedExtrasSubtotalAmount must be a decimal string with exactly two decimals.',
      })
      .optional(),
    expectedExtrasCurrency: z
      .string()
      .regex(CURRENCY_CODE_PATTERN, {
        message: 'expectedExtrasCurrency must be a 3-letter currency code.',
      })
      .optional(),
  })
  .refine(
    (item) =>
      !item.menuSelections ||
      (item.expectedMenuSubtotalAmount !== undefined &&
        item.expectedMenuCurrency !== undefined),
    {
      message: 'A menu pre-order needs the subtotal the customer confirmed.',
      path: ['expectedMenuSubtotalAmount'],
    },
  )
  .refine(
    (item) =>
      !item.extraSelections ||
      (item.expectedExtrasSubtotalAmount !== undefined &&
        item.expectedExtrasCurrency !== undefined),
    {
      message: 'Optional extras need the subtotal the customer confirmed.',
      path: ['expectedExtrasSubtotalAmount'],
    },
  );

const guestContactSnapshotSchema = z.object({
  fullName: z.string().trim().min(1).max(255),
  email: z.string().trim().email(),
  phone: z.string().trim().min(1).max(50).optional(),
});

export const createBookingSchema = z.object({
  params: passthroughParams,
  query: passthroughQuery,
  body: z.object({
    items: z.array(bookingItemInputSchema).min(1),
    guestContactSnapshot: guestContactSnapshotSchema,
    customerNotes: z.string().trim().max(2000).optional(),
    // Pass 8 (Multi-Currency / CBA FX Pricing) — the only FX-related input
    // a client may ever supply (brief §30: no client-supplied rate is
    // trusted). A fixed enum, never an arbitrary ISO code; omitted means
    // "book in AMD," the same as before this pass existed.
    displayCurrencyCode: z.enum(['AMD', 'USD', 'RUB']).optional(),
    // Phase B5: the language the customer read the optional extras in —
    // the snapshot's titles are stored in it (else the catalog's fallback).
    locale: z.enum(['en', 'hy', 'ru']).optional(),
  }),
});

export const bookingIdParamsSchema = z.object({
  params: idParams,
  query: passthroughQuery,
  body: z.any(),
});

export const rejectBookingSchema = z.object({
  params: idParams,
  query: passthroughQuery,
  body: z.object({
    reason: z.string().trim().max(500).optional(),
  }),
});

export const cancelBookingSchema = z.object({
  params: idParams,
  query: passthroughQuery,
  body: z.object({
    reason: z.string().trim().max(500).optional(),
  }),
});

/** By travel day, the nearest first: only for one's own bookings. */
export const TRIP_SORT = 'soonest';

/** Whose bookings are asked for, when not one's own. */
const isAboutOthers = ({ partnerId, customerId, viewAll }) =>
  partnerId !== undefined || customerId !== undefined || viewAll;

export const listBookingsQuerySchema = z.object({
  params: passthroughParams,
  query: z
    .object({
      partnerId: z.coerce.number().int().positive().optional(),
      // Phase 11 Admin Platform: an admin looking up one specific
      // customer's booking history (e.g. from the User Management detail
      // page) — requires `booking.view_all`, same as the platform-wide
      // `viewAll` flag (see `BookingService.listBookings`). Query param is
      // `customerId`, matching this file's existing `partnerId` naming
      // convention (short form, not `*UserId`) — mapped to the internal
      // `customerUserId` filter key in the controller.
      customerId: z.coerce.number().int().positive().optional(),
      // `z.coerce.boolean()` would coerce the literal string "false" to
      // `true` (any non-empty string is truthy) — an explicit string
      // comparison is required for a query-string boolean.
      viewAll: z
        .string()
        .optional()
        .transform((value) => value === 'true'),
      // Phase 9 (Partner Dashboard): lets a partner's booking-management
      // workspace narrow server-side (e.g. PENDING_VENDOR to find bookings
      // needing action) — mirrors `GET /listings`'s existing `status` param.
      status: z.enum(BOOKING_STATUSES).optional(),
      // Launch-blocker remediation (P0-B/4D): lets the admin bookings
      // screen filter for REQUIRES_MANUAL_REVIEW — real backend filtering
      // (see mysqlBookingRepository.js#list), not a client-side narrowing
      // of one already-paginated page.
      refundStatus: z.enum(BOOKING_REFUND_STATUSES).optional(),
      // Sprint D-2 (Partner Calendar source-aware UX): lets the Partner
      // Calendar's Week/Day views find which of a partner's bookings touch
      // one `bookable_unit_id` within a date span, reusing this existing
      // list endpoint (`booking_items.bookable_unit_id`/`date_from`/
      // `date_to` already carry this — see
      // `mysqlBookingRepository.js#list`) rather than a second bookings
      // endpoint. Only meaningful alongside `partnerId` (or the plain
      // caller-own-bookings branch) — `BookingService.listBookings` already
      // gates every branch by ownership/permission before this narrows
      // further, so this can never be used to discover another partner's
      // bookings by guessing a unit id.
      unitId: z.coerce.number().int().positive().optional(),
      from: isoDateSchema.optional(),
      to: isoDateSchema.optional(),
      // A company's list and the platform-wide one: a booking by its
      // reference, customer, and listing or company; by its listing; and by
      // the business days it was made on.
      keyword: z.string().trim().min(1).max(180).optional(),
      listingId: z.coerce.number().int().positive().optional(),
      createdFrom: isoDateSchema.optional(),
      createdTo: isoDateSchema.optional(),
      // A customer's own bookings: which part of them.
      group: z.enum(CUSTOMER_BOOKING_GROUP_VALUES).optional(),
      sort: z.enum([...SORT_ORDERS, TRIP_SORT]).optional(),
      cursor: z.string().optional(),
      limit: z.coerce.number().int().positive().max(100).optional(),
    })
    .superRefine((query, context) => {
      if (!isAboutOthers(query)) return;
      ['group', 'sort'].forEach((name) => {
        if (query[name] === undefined || SORT_ORDERS.includes(query[name])) {
          return;
        }
        context.addIssue({
          code: 'custom',
          path: [name],
          message: "Only for the caller's own bookings.",
        });
      });
    }),
  body: z.any(),
});

export const resolveRefundReviewSchema = z.object({
  params: idParams,
  query: passthroughQuery,
  body: z.object({
    reason: z.string().trim().min(1).max(1000),
  }),
});
