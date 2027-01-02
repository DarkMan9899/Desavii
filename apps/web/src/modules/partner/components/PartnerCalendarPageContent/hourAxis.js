/**
 * The hours a listing's departures are drawn on: from the hour before the
 * first one starts to the hour after the last one ends. The axis depends on
 * the departures only, so it stays put from day to day.
 */

const MINUTES_IN_HOUR = 60;
const LAST_HOUR = 24;
// Below this a block has no room for its text.
const SHORTEST_BLOCK_HOURS = 1;

/** `"09:30:00"` as `9.5`. */
function toHours(time) {
  const [hours, minutes] = time.split(':').map(Number);
  return hours + minutes / MINUTES_IN_HOUR;
}

/** A departure that ends after midnight fills the day it starts on. */
function getHours(unit) {
  const start = toHours(unit.time_slot_start);
  const end = toHours(unit.time_slot_end);
  return { start, end: end > start ? end : LAST_HOUR };
}

/**
 * @param {Array<{time_slot_start: string, time_slot_end: string}>} units at
 *   least one
 * @returns {{first: number, count: number, labels: string[]}}
 */
export function buildHourAxis(units) {
  const hours = units.map(getHours);
  const first = Math.max(
    Math.floor(Math.min(...hours.map(({ start }) => start))) - 1,
    0,
  );
  const last = Math.min(
    Math.ceil(Math.max(...hours.map(({ end }) => end))) + 1,
    LAST_HOUR,
  );
  const count = last - first;
  return {
    first,
    count,
    labels: Array.from(
      { length: count },
      (_, index) => `${String(first + index).padStart(2, '0')}:00`,
    ),
  };
}

/** Where a departure stands on the axis, as shares of its whole length. */
export function placeOnAxis(unit, { first, count }) {
  const { start, end } = getHours(unit);
  return {
    top: (start - first) / count,
    height: Math.max(end - start, SHORTEST_BLOCK_HOURS) / count,
  };
}
