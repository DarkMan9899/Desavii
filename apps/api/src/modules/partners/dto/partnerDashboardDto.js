/**
 * Response of `GET /partners/:id/dashboard`. A subject the viewer's company
 * role may not see is `null`. Everything under `bookings.activity` describes
 * the chosen days, `previous` the same number of days before them; the rest
 * describes the company now.
 */

/** A booking in a dashboard's list, without the contacts of the guest. */
export function toBookingRowResponse(row) {
  return {
    id: row.id,
    booking_reference: row.bookingReference,
    listing_id: row.listingId,
    listing_title: row.listingTitle ?? null,
    customer_display_name:
      [row.customerFirstName, row.customerLastName].filter(Boolean).join(' ') ||
      null,
    date_from: row.dateFrom ?? null,
    date_to: row.dateTo ?? null,
    start_time: row.startTime ?? null,
    requested_at: row.requestedAt,
    ...(row.answerBy ? { answer_by: row.answerBy } : {}),
  };
}

const toBookingListResponse = ({ total, rows }) => ({
  total,
  items: rows.map(toBookingRowResponse),
});

export function toPartnerDashboardResponse({
  today,
  period,
  bookings,
  listings,
  availability,
}) {
  const { activity } = bookings;
  return {
    today,
    range: {
      key: period.range,
      from: period.from,
      to: period.to,
      previous_from: period.previousFrom,
      previous_to: period.previousTo,
    },
    bookings: {
      pending: toBookingListResponse(bookings.pending),
      today: toBookingListResponse(bookings.today),
      upcoming: toBookingListResponse(bookings.upcoming),
      activity: {
        received: activity.received,
        confirmed: activity.confirmed,
        cancelled: activity.cancelled,
        by_status: activity.byStatus,
        by_day: activity.byDay,
      },
    },
    listings: listings && {
      by_status: listings.byStatus,
      attention: {
        total: listings.attention.total,
        items: listings.attention.rows,
      },
    },
    availability: availability && {
      units: availability.units,
      unavailable_today: availability.unavailable,
    },
  };
}

export default toPartnerDashboardResponse;
