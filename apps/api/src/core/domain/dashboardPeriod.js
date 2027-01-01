/**
 * The period an Admin dashboard describes: whole business days
 * (Asia/Yerevan calendar dates, `YYYY-MM-DD`), both ends included, and the
 * equally long period right before it for comparison.
 *
 * Pure date arithmetic on calendar dates; "today" is passed in by the
 * caller, who reads it from the database clock.
 */

export const DASHBOARD_RANGES = Object.freeze({
  TODAY: 'today',
  LAST_7_DAYS: '7d',
  LAST_30_DAYS: '30d',
  LAST_90_DAYS: '90d',
  CUSTOM: 'custom',
});

export const DEFAULT_DASHBOARD_RANGE = DASHBOARD_RANGES.LAST_30_DAYS;

/** The longest custom period: one chart point a day stays readable. */
export const MAX_CUSTOM_RANGE_DAYS = 366;

const DAYS_BY_RANGE = Object.freeze({
  [DASHBOARD_RANGES.TODAY]: 1,
  [DASHBOARD_RANGES.LAST_7_DAYS]: 7,
  [DASHBOARD_RANGES.LAST_30_DAYS]: 30,
  [DASHBOARD_RANGES.LAST_90_DAYS]: 90,
});

const DAY_MS = 24 * 60 * 60 * 1000;

function toTime(day) {
  return Date.parse(`${day}T00:00:00Z`);
}

/** @returns {string} the calendar date `count` days after `day` */
export function shiftDay(day, count) {
  return new Date(toTime(day) + count * DAY_MS).toISOString().slice(0, 10);
}

/** @returns {number} how many days `from`..`to` covers, both included */
export function countDays(from, to) {
  return Math.round((toTime(to) - toTime(from)) / DAY_MS) + 1;
}

/** @returns {string[]} every day of `from`..`to`, both included */
export function listDays(from, to) {
  return Array.from({ length: countDays(from, to) }, (_, index) =>
    shiftDay(from, index),
  );
}

/**
 * @param {{range?: string, from?: string, to?: string}} request
 * @param {string} today - the current business date
 */
export function resolveDashboardPeriod(
  { range = DEFAULT_DASHBOARD_RANGE, from, to },
  today,
) {
  const current =
    range === DASHBOARD_RANGES.CUSTOM
      ? { from, to }
      : { from: shiftDay(today, 1 - DAYS_BY_RANGE[range]), to: today };
  const days = countDays(current.from, current.to);
  return {
    range,
    ...current,
    previousFrom: shiftDay(current.from, -days),
    previousTo: shiftDay(current.from, -1),
  };
}
