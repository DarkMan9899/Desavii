/**
 * `bookings` module public export surface (FRONTEND_ARCHITECTURE.md
 * §6.2) — the ONLY entry point other modules/pages may import from
 * (§6.3).
 */

export { default as BookingsPageContent } from './components/BookingsPageContent/BookingsPageContent.jsx';
export { default as BookingDetailPageContent } from './components/BookingDetailPageContent/BookingDetailPageContent.jsx';
export { default as BookingCheckoutPageContent } from './components/BookingCheckoutPageContent/BookingCheckoutPageContent.jsx';
// The customer's own bookings, also on the account's Overview.
export { default as BookingTicket } from './components/BookingTicket/BookingTicket.jsx';
export { default as BookingCover } from './components/BookingCover/BookingCover.jsx';
export { default as TripDates } from './components/TripDates/TripDates.jsx';
export { BOOKING_SORTS } from './constants/customerBookings.js';
export { default as BookingStatusBadge } from './components/BookingStatusBadge/BookingStatusBadge.jsx';
// Step L6.2H2B: a booking's total, or free-reservation wording.
export { default as BookingTotal } from './components/BookingTotal/BookingTotal.jsx';
export {
  isFreeReservation,
  resolvePartySize,
} from './utils/restaurantReservation.js';
export { bookingItemRows } from './utils/bookingItemRows.js';
export { bookingTicketFacts } from './utils/bookingTicketFacts.js';
export { default as BookingItems } from './components/BookingItems/BookingItems.jsx';
export { computeNights } from './utils/computeNights.js';
export { hourlyStayRows, isHourlyItem } from './utils/hourlyStayRows.js';
export { resolveUnitNounKey } from './utils/resolveUnitNounKey.js';
// Restaurant pre-order (docs/BOOKING_WIDGET_REBUILD.md §5): table only or
// table + dishes, and the stored dish snapshot, on every booking detail.
export { default as BookingItemMenuPreorder } from './components/BookingItemMenuPreorder/BookingItemMenuPreorder.jsx';
export { default as BookingItemExtras } from './components/BookingItemExtras/BookingItemExtras.jsx';
export { useMyBookingsQuery } from './queries/useMyBookingsQuery.js';

// Phase 9 (Partner Dashboard).
export { default as useBookingQuery } from './queries/useBookingQuery.js';
export { default as usePartnerBookingsQuery } from './queries/usePartnerBookingsQuery.js';
export { default as useBookingHistoryQuery } from './queries/useBookingHistoryQuery.js';
// Sprint D-2 (Partner Calendar source-aware UX).
export { default as useUnitBookingsQuery } from './queries/useUnitBookingsQuery.js';
export { default as useConfirmBookingMutation } from './mutations/useConfirmBookingMutation.js';
export { default as useRejectBookingMutation } from './mutations/useRejectBookingMutation.js';
export { default as useCancelBookingMutation } from './mutations/useCancelBookingMutation.js';
// P2.2C: Partner self-service Complete/No-show, reusing the same
// already-authorized endpoints the admin surface calls.
export { default as useCompleteBookingMutation } from './mutations/useCompleteBookingMutation.js';
export { default as useMarkNoShowMutation } from './mutations/useMarkNoShowMutation.js';
export { BOOKING_STATUS_KEYS } from './constants/bookingStatuses.js';
