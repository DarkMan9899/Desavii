/**
 * What a line of the schedule says about a booking on that day: what the
 * guest does (arrives, picks the car up, takes a table), at what hour, and
 * what was booked for how many.
 */

import {
  resolveDeparturePeopleCount,
  resolveDeparturePeopleKey,
} from '../../../utils/departurePeople.js';
import { formatTimeRange } from '../../../utils/formatTimeRange.js';

export const PHASES = Object.freeze({
  STARTS: 'STARTS',
  ENDS: 'ENDS',
  CONTINUES: 'CONTINUES',
});

const HOURS_AND_MINUTES = 5;
// Each kind of booking has its own words for the day it starts and ends.
const KIND_BY_BOOKING_TYPE = {
  HOTEL_ROOM_BOOKING: 'stay',
  PROPERTY_BOOKING: 'stay',
  CAR_RENTAL_BOOKING: 'rental',
  RESTAURANT_RESERVATION: 'table',
};
const OTHER_KIND = 'visit';

const toMinutes = (time) => time?.slice(0, HOURS_AND_MINUTES);

export function phaseKey({ booking_type: type, phase }) {
  return `employee.schedule.phases.${KIND_BY_BOOKING_TYPE[type] ?? OTHER_KIND}.${phase}`;
}

/** The hours that matter on this day, or `null` when the booking has none. */
export function phaseTime({ phase, date_from: from, date_to: to, items }) {
  const [first] = items;
  if (!first || phase === PHASES.CONTINUES) return null;
  if (phase === PHASES.ENDS) return toMinutes(first.end_time) ?? null;
  // The end of a booking over several days is on another day.
  return formatTimeRange(
    toMinutes(first.start_time),
    from === to ? toMinutes(first.end_time) : undefined,
  );
}

function itemFacts(t, item, formatNumber) {
  const travelling = resolveDeparturePeopleCount(item);
  const people = travelling ?? item.guest_count;
  const isSeveral = travelling === null && item.quantity > 1;
  return [
    isSeveral
      ? t('employee.schedule.several', {
          name: item.unit_label,
          value: formatNumber(item.quantity),
        })
      : item.unit_label,
    people &&
      t('employee.schedule.people', {
        who: t(`bookings.departurePeople.${resolveDeparturePeopleKey()}`),
        value: formatNumber(people),
      }),
  ].filter(Boolean);
}

/** @returns {string} the listing, its units and people, in one line */
export function describeBooked(t, booking, formatNumber) {
  return [
    booking.listing_title ?? booking.booking_reference,
    ...booking.items.flatMap((item) => itemFacts(t, item, formatNumber)),
  ].join(' · ');
}

/** Where a car is handed over on this day, when that was agreed. */
export function handoverPlace({ phase, items }) {
  const [first] = items;
  if (phase === PHASES.STARTS) return first?.pickup_location ?? null;
  return phase === PHASES.ENDS ? (first?.return_location ?? null) : null;
}
