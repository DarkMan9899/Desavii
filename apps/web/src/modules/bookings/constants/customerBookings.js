/**
 * How a customer's own bookings are divided — the groups of
 * `GET /bookings?group=` (`customerBookingGroups.js` in the API) with the
 * statuses each can hold. A request nobody has answered is never shown as a
 * reservation.
 */

export const CUSTOMER_BOOKING_GROUPS = Object.freeze([
  { id: 'requests', statuses: ['DRAFT', 'PENDING_VENDOR'] },
  { id: 'upcoming', statuses: ['CONFIRMED'] },
  { id: 'past', statuses: ['COMPLETED', 'NO_SHOW', 'CONFIRMED'] },
  {
    id: 'closed',
    statuses: [
      'REJECTED',
      'CANCELLED_BY_CUSTOMER',
      'CANCELLED_BY_VENDOR',
      'EXPIRED',
    ],
  },
]);

export const BOOKING_SORTS = Object.freeze({
  NEWEST: 'newest',
  OLDEST: 'oldest',
  // By the day of the trip, not of the request.
  SOONEST: 'soonest',
});

const REQUEST_STATUSES = CUSTOMER_BOOKING_GROUPS[0].statuses;
const CLOSED_STATUSES = CUSTOMER_BOOKING_GROUPS[3].statuses;

/** Asked for, and not answered yet. */
export const isBookingRequest = (status) => REQUEST_STATUSES.includes(status);

/** Never became a trip, or no longer will. */
export const isClosedBooking = (status) => CLOSED_STATUSES.includes(status);
