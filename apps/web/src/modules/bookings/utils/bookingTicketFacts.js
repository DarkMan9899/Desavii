/**
 * What a customer needs to tell one booking from another at a glance: what
 * was booked, for how many, at what time. Built from the list's own summary
 * (`toBookingSummaryResponse`); a fact the booking does not have is left out.
 */

import {
  resolveDeparturePeopleCount,
  resolveDeparturePeopleKey,
} from '../../../utils/departurePeople.js';
import { formatTimeRange } from '../../../utils/formatTimeRange.js';
import { computeNights } from './computeNights.js';

const HOURS_AND_MINUTES = 5;

const toClock = (time) => time && String(time).slice(0, HOURS_AND_MINUTES);

function peopleFact(t, booking) {
  const people = resolveDeparturePeopleCount(booking);
  if (people !== null) {
    const key = resolveDeparturePeopleKey({
      categorySlug: booking.listing_category_slug,
    });
    return `${t(`bookings.departurePeople.${key}`)}: ${people}`;
  }
  return booking.guest_count
    ? `${t('bookings.detail.guests')}: ${booking.guest_count}`
    : null;
}

/** The part of the day it takes, or how many nights; `null` when neither. */
export function bookingDuration(t, booking) {
  const nights = computeNights(booking);
  return nights === null
    ? formatTimeRange(toClock(booking.start_time), toClock(booking.end_time))
    : t('bookings.ticket.nights', { count: nights });
}

/** @returns {Array<{id: 'unit' | 'people' | 'menu' | 'extras', text: string}>} */
export function bookingTicketFacts(t, booking) {
  const others = (booking.item_count ?? 1) - 1;
  const unit =
    others > 0 && booking.unit_label
      ? `${booking.unit_label} ${t('bookings.ticket.moreItems', { count: others })}`
      : booking.unit_label;
  return [
    { id: 'unit', text: unit },
    { id: 'people', text: peopleFact(t, booking) },
    {
      id: 'menu',
      text: booking.has_menu_preorder && t('bookings.ticket.withMenu'),
    },
    {
      id: 'extras',
      text: booking.has_extras && t('bookings.ticket.withExtras'),
    },
  ].filter(({ text }) => Boolean(text));
}
