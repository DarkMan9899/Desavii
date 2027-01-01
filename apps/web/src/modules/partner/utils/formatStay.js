/**
 * The days of a booking in one line: a period, or one day with the hour it
 * starts at.
 */

import { EMPTY_VALUE } from '../../../hooks/useWorkspaceFormat.js';

const HOURS_AND_MINUTES = 5;

/**
 * @param {{date_from: string|null, date_to?: string|null, start_time?: string|null}} stay
 * @param {(day: string) => string} formatDay
 */
export default function formatStay(stay, formatDay) {
  const { date_from: from, date_to: to, start_time: startTime } = stay;
  if (!from) return EMPTY_VALUE;
  if (to && to !== from) return `${formatDay(from)} – ${formatDay(to)}`;
  return startTime
    ? `${formatDay(from)}, ${startTime.slice(0, HOURS_AND_MINUTES)}`
    : formatDay(from);
}
