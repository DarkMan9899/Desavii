/**
 * Pure date helpers of the calendar's views. UTC-anchored (`T00:00:00Z`) throughout, matching
 * `reservationEstimate.js#addDays`'s own convention — never local-`Date`
 * arithmetic, which is exactly the class of bug `dateFormat.js` (API
 * side) already had to fix once for `DATE`-column drift.
 *
 * "Today" is the Asia/Yerevan business date (`utils/businessDate.js`),
 * never the UTC date, which still reads yesterday between 00:00 and 04:00
 * in Yerevan (Calendar Excellence).
 */

import {
  addBusinessDays,
  getBusinessToday,
} from '../../../../utils/businessDate.js';

export const addDays = addBusinessDays;

/** Monday-first ISO week containing `iso`. */
export function startOfWeek(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return addDays(iso, diffToMonday);
}

export function weekDates(weekStartIso) {
  return Array.from({ length: 7 }, (_, i) => addDays(weekStartIso, i));
}

export function todayIso(now = new Date()) {
  return getBusinessToday(now);
}
