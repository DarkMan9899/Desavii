/**
 * Bookings module route wiring (BACKEND_ARCHITECTURE.md §2: route wiring
 * only, no logic). Every route requires authentication — there is no
 * public/unauthenticated view of a booking, unlike Listings/Availability's
 * public browse surfaces. Making a booking also needs a verified email
 * address (Phase 1.8 closure); viewing and managing earlier ones does not.
 */

import { Router } from 'express';
import { validate } from '../../validation/validate.js';
import {
  createBookingSchema,
  bookingIdParamsSchema,
  rejectBookingSchema,
  cancelBookingSchema,
  listBookingsQuerySchema,
  resolveRefundReviewSchema,
} from './validators/bookingValidators.js';

export default function createBookingRoutes({ bookingController, guards }) {
  const router = Router();
  const { requireAuth, requireVerifiedEmail } = guards;

  router.post(
    '/',
    requireAuth,
    requireVerifiedEmail,
    validate(createBookingSchema),
    bookingController.create,
  );

  router.get(
    '/',
    requireAuth,
    validate(listBookingsQuerySchema),
    bookingController.list,
  );

  router.get(
    '/:id',
    requireAuth,
    validate(bookingIdParamsSchema),
    bookingController.get,
  );

  // Stage 11.4 (Admin Platform — Booking Operations): surfaces the
  // previously write-only `booking_status_history` table. Same
  // visibility rule as `GET /:id` (own booking, owning partner, or
  // `booking.view_all`) — enforced inside `BookingService.getStatusHistory`.
  router.get(
    '/:id/history',
    requireAuth,
    validate(bookingIdParamsSchema),
    bookingController.getStatusHistory,
  );

  router.post(
    '/:id/confirm',
    requireAuth,
    validate(bookingIdParamsSchema),
    bookingController.confirm,
  );

  router.post(
    '/:id/reject',
    requireAuth,
    validate(rejectBookingSchema),
    bookingController.reject,
  );

  router.post(
    '/:id/cancel',
    requireAuth,
    validate(cancelBookingSchema),
    bookingController.cancel,
  );

  router.post(
    '/:id/complete',
    requireAuth,
    validate(bookingIdParamsSchema),
    bookingController.complete,
  );

  router.post(
    '/:id/no-show',
    requireAuth,
    validate(bookingIdParamsSchema),
    bookingController.noShow,
  );

  // Launch-blocker remediation (P0-B/4B): admin-only resolution of a
  // REQUIRES_MANUAL_REVIEW booking without issuing a refund. Permission
  // (payment.refund, no owner-fallback) is enforced inside
  // BookingService#resolveRefundReviewWithoutRefund, same split every
  // other route in this file already follows.
  router.post(
    '/:id/resolve-refund-review',
    requireAuth,
    validate(resolveRefundReviewSchema),
    bookingController.resolveRefundReview,
  );

  return router;
}
