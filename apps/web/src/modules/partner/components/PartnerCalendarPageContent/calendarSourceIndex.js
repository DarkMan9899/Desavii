/**
 * What happens on each day of one unit: the four kinds of rows the calendar
 * reads (Desavii bookings, active holds, manual blocks, reservations made
 * elsewhere) as one date-keyed index of events, which the month, the week,
 * the day and the panel of the chosen dates all read.
 *
 * An event is on the days it takes, by the same rule as the inventory
 * itself (`resolveConsumedRange`): a hotel night of 24–25 October is on the
 * 24th only, and the 25th is free. A booking that was declined, cancelled
 * or has expired takes nothing and is left out.
 */

import { resolveConsumedRange } from '../../../listings/index.js';
import { addDays } from './calendarDateGrid.js';

export const SOURCE_TYPES = {
  BOOKING: 'BOOKING',
  HOLD: 'HOLD',
  BLOCK: 'BLOCK',
  EXTERNAL: 'EXTERNAL',
};

const OCCUPYING_BOOKING_STATUSES = new Set([
  'PENDING_VENDOR',
  'CONFIRMED',
  'COMPLETED',
  'NO_SHOW',
]);

/** Inclusive `[from, to]` -> `["2027-07-01", "2027-07-02", ...]`, clamped to `windowFrom`/`windowTo` when given. */
function datesInRange(from, to, windowFrom, windowTo) {
  const start = windowFrom && windowFrom > from ? windowFrom : from;
  const end = windowTo && windowTo < to ? windowTo : to;
  const dates = [];
  for (let date = start; date <= end; date = addDays(date, 1)) {
    dates.push(date);
  }
  return dates;
}

function addEvent(index, date, event) {
  const existing = index.get(date);
  if (existing) {
    existing.push(event);
  } else {
    index.set(date, [event]);
  }
}

const fromBooking = (booking) => ({
  sourceType: SOURCE_TYPES.BOOKING,
  id: booking.id,
  dateFrom: booking.date_from,
  dateTo: booking.date_to,
  status: booking.status,
  bookingReference: booking.booking_reference,
  customerDisplayName: booking.customer_display_name ?? null,
});

const fromHold = (hold) => ({
  sourceType: SOURCE_TYPES.HOLD,
  id: hold.id,
  dateFrom: hold.date_from,
  dateTo: hold.date_to,
  expiresAt: hold.expires_at,
});

const fromBlock = (block) => ({
  sourceType: SOURCE_TYPES.BLOCK,
  id: block.id,
  dateFrom: block.date_from,
  dateTo: block.date_to,
  quantity: block.quantity,
  reasonCode: block.reason_code,
  notes: block.notes,
});

const fromExternal = (reservation) => ({
  sourceType: SOURCE_TYPES.EXTERNAL,
  id: reservation.id,
  dateFrom: reservation.date_from,
  dateTo: reservation.date_to,
  quantity: reservation.quantity,
  sourceCode: reservation.source_code,
  guestName: reservation.guest_name,
  externalReference: reservation.external_reference,
  connectionId: reservation.connection_id,
});

/**
 * @param {object} raw
 * @param {Array} [raw.bookings] - `GET /bookings?partnerId&unitId&from&to` summary rows.
 * @param {Array} [raw.holds] - `GET /availability/units/:id/holds` rows.
 * @param {Array} [raw.blocks] - `GET /availability/blocks?listingId=` rows, unfiltered by unit/released.
 * @param {Array} [raw.externalReservations] - `GET /availability/external-reservations?listingId=` rows, unfiltered by unit/cancelled.
 * @param {{id: number, bookable_unit_type: string}} unit - blocks and outside reservations of the listing's other units are left out.
 * @param {{from?: string, to?: string}} [window] - clamps date iteration to the visible range.
 * @returns {Map<string, Array<object>>} date (ISO) -> its events, each `{ sourceType, id, dateFrom, dateTo, ...sourceFields }`.
 */
export function buildDaySourceIndex(
  { bookings = [], holds = [], blocks = [], externalReservations = [] },
  unit,
  { from: windowFrom, to: windowTo } = {},
) {
  const isOfUnit = (row) => row.bookable_unit_id === unit.id;
  const events = [
    ...bookings
      .filter(
        (booking) =>
          booking.date_from &&
          booking.date_to &&
          OCCUPYING_BOOKING_STATUSES.has(booking.status),
      )
      .map(fromBooking),
    ...holds.filter(isOfUnit).map(fromHold),
    ...blocks
      .filter((block) => isOfUnit(block) && !block.released_at)
      .map(fromBlock),
    ...externalReservations
      .filter((row) => isOfUnit(row) && !row.cancelled_at)
      .map(fromExternal),
  ];

  const index = new Map();
  events.forEach((event) => {
    const taken = resolveConsumedRange(
      unit.bookable_unit_type,
      event.dateFrom,
      event.dateTo,
    );
    datesInRange(taken.dateFrom, taken.dateTo, windowFrom, windowTo).forEach(
      (date) => addEvent(index, date, event),
    );
  });
  return index;
}

export function getDaySources(index, date) {
  return index.get(date) ?? [];
}

/** The events of a period, each once however many days it takes. */
export function getPeriodSources(index, from, to) {
  const events = new Map();
  datesInRange(from, to).forEach((date) =>
    getDaySources(index, date).forEach((event) =>
      events.set(`${event.sourceType}-${event.id}`, event),
    ),
  );
  return [...events.values()];
}
