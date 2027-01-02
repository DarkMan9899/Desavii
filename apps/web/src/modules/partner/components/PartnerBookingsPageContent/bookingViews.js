/**
 * The questions a company opens its bookings with, each as the filters that
 * answer it. The days are business days.
 */

import { addBusinessDays } from '../../../../utils/businessDate.js';

const NEXT_DAYS = 7;

/** @param {string} today `YYYY-MM-DD` */
export function bookingViews(today) {
  return [
    { id: 'all', filters: {} },
    { id: 'requests', filters: { status: 'PENDING_VENDOR' } },
    {
      id: 'today',
      filters: { status: 'CONFIRMED', from: today, to: today },
    },
    {
      id: 'nextDays',
      filters: {
        status: 'CONFIRMED',
        from: addBusinessDays(today, 1),
        to: addBusinessDays(today, NEXT_DAYS),
      },
    },
  ];
}

/** The view whose filters are exactly the ones in use, if any. */
export function activeBookingView(views, filters) {
  const { sort, ...chosen } = filters;
  return views.find((view) =>
    Object.entries(chosen).every(
      ([name, value]) => value === (view.filters[name] ?? ''),
    ),
  )?.id;
}
