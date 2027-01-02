/**
 * What was booked, as labelled facts. Each kind of booking has its own: an
 * hourly stay its hours, a restaurant its party, a departure its people, a
 * rental its pickup and return, a stay its nights and guests.
 */

import { formatTimeRange } from '../../../utils/formatTimeRange.js';
import {
  resolveDeparturePeopleCount,
  resolveDeparturePeopleKey,
} from '../../../utils/departurePeople.js';
import { computeNights } from './computeNights.js';
import { hourlyStayRows, isHourlyItem } from './hourlyStayRows.js';
import { resolveUnitNounKey } from './resolveUnitNounKey.js';
import { resolvePartySize } from './restaurantReservation.js';

const RENTAL_UNIT_TYPE = 'VEHICLE';

const DATE_LABEL_BY_BOOKING_TYPE = {
  HOTEL_ROOM_BOOKING: 'checkInOut',
  PROPERTY_BOOKING: 'checkInOut',
  CAR_RENTAL_BOOKING: 'rentalDates',
  TOUR_BOOKING: 'departureDate',
  RESTAURANT_RESERVATION: 'reservationDate',
};

const joined = (parts) => parts.filter(Boolean).join(' · ');

/** A rental's two ends on two days: each day with its own time and place. */
function rentalRows(t, item, formatDay) {
  return [
    {
      label: t('bookings.detail.pickup'),
      value: joined([
        formatDay(item.date_from),
        item.start_time,
        item.pickup_location,
      ]),
    },
    {
      label: t('bookings.detail.return'),
      value: joined([
        formatDay(item.date_to),
        item.end_time,
        item.return_location,
      ]),
    },
  ];
}

function dateRows(t, booking, item, formatDay) {
  const dateLabel = DATE_LABEL_BY_BOOKING_TYPE[booking.booking_type] ?? 'dates';
  const from = formatDay(item.date_from);
  const to = formatDay(item.date_to);
  return [
    {
      label: t(`bookings.detail.dateRangeLabel.${dateLabel}`),
      value: from === to ? from : `${from} – ${to}`,
    },
    {
      label: t('bookings.detail.time'),
      value: formatTimeRange(item.start_time, item.end_time),
    },
    {
      label: t('bookings.detail.pickupLocation'),
      value: item.pickup_location,
    },
    {
      label: t('bookings.detail.returnLocation'),
      value: item.return_location,
    },
    { label: t('bookings.detail.nights'), value: computeNights(item) },
  ];
}

function peopleRows(t, booking, item, isForGuest) {
  const people = resolveDeparturePeopleCount(item);
  if (people !== null) {
    const peopleKey = resolveDeparturePeopleKey({
      categorySlug: booking.listing_category_slug,
    });
    return [
      { label: t(`bookings.departurePeople.${peopleKey}`), value: people },
    ];
  }
  return [
    {
      label: t('bookings.detail.quantity'),
      // One table or one car goes without saying.
      value: isForGuest && item.quantity === 1 ? null : item.quantity,
    },
    {
      label: t('bookings.detail.guests'),
      // Named guests: a list for the company, not how many are coming.
      value: isForGuest ? null : item.guests.length || null,
    },
  ];
}

/**
 * @param {Function} t
 * @param {object} booking
 * @param {object} item one of the booking's items
 * @param {(day: string) => string} formatDay
 * @param {{isForGuest?: boolean}} [options] the traveller's own view of it
 * @returns {Array<{label: string, value: string | number}>}
 */
export function bookingItemRows(
  t,
  booking,
  item,
  formatDay,
  { isForGuest = false } = {},
) {
  const isRental = isForGuest && item.bookable_unit_type === RENTAL_UNIT_TYPE;
  const rows = [
    {
      label: t(
        resolveUnitNounKey(item.bookable_unit_type, 'bookings.detail.roomType'),
      ),
      value: item.unit_label,
    },
    ...(isHourlyItem(item)
      ? hourlyStayRows(t, item, { formatDate: formatDay })
      : [
          ...(isRental
            ? rentalRows(t, item, formatDay)
            : dateRows(t, booking, item, formatDay)),
          {
            label: t('bookings.detail.partySize'),
            value: resolvePartySize(item),
          },
          ...peopleRows(t, booking, item, isForGuest),
        ]),
  ];
  // A fact the booking does not have is left out, not shown empty.
  return rows
    .filter(
      ({ value }) => value !== null && value !== undefined && value !== '',
    )
    .map(({ label, value }) => ({ label, value }));
}
