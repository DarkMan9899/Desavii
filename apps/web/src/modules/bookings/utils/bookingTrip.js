/** A booking's days as a whole, from all of its items. */

const firstOf = (days) => days.reduce((a, b) => (b < a ? b : a));
const lastOf = (days) => days.reduce((a, b) => (b > a ? b : a));

/**
 * The single booking in the shape of the list's summary, so one component
 * shows the days of both.
 */
export function toTripSummary(booking) {
  const [first] = booking.items;
  return {
    ...booking,
    bookable_unit_type: first?.bookable_unit_type,
    start_time: first?.start_time,
    end_time: first?.end_time,
    date_from: first && firstOf(booking.items.map((item) => item.date_from)),
    date_to: first && lastOf(booking.items.map((item) => item.date_to)),
  };
}

/** @returns {string} one day, or the first and the last */
export function formatTripDays({ date_from: from, date_to: to }, formatDay) {
  return !to || from === to
    ? formatDay(from)
    : `${formatDay(from)} – ${formatDay(to)}`;
}
