/**
 * Responses of `GET /partners/:id/schedule` and
 * `GET /partners/:id/booking-changes`. Neither carries money or the contacts
 * of a guest: those are on the booking itself.
 */

import { toBookingRowResponse } from './partnerDashboardDto.js';

const toItemResponse = (item) => ({
  id: item.id,
  unit_label: item.unitLabel,
  bookable_unit_type: item.bookableUnitTypeCode,
  quantity: item.quantity,
  guest_count: item.guestCount ?? null,
  start_time: item.startTime ?? null,
  end_time: item.endTime ?? null,
  pickup_location: item.pickupLocation ?? null,
  return_location: item.returnLocation ?? null,
});

export function toScheduleResponse({ today, day, total, bookings }) {
  return {
    today,
    date: day,
    total,
    bookings: bookings.map((booking) => ({
      ...toBookingRowResponse(booking),
      booking_type: booking.bookingTypeCode,
      status: booking.statusCode,
      phase: booking.phase,
      items: booking.items.map(toItemResponse),
    })),
  };
}

export function toBookingChangeResponse(change) {
  return {
    id: change.id,
    booking_id: change.bookingId,
    booking_reference: change.bookingReference,
    listing_title: change.listingTitle ?? null,
    customer_display_name:
      [change.customerFirstName, change.customerLastName]
        .filter(Boolean)
        .join(' ') || null,
    to_status: change.toStatusCode,
    actor: change.actor,
    changed_at: change.changedAt,
  };
}
