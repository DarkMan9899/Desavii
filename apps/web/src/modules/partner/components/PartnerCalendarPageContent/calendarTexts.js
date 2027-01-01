/** The words of the calendar's cells, shared by the month and the week. */

const DAY_STATUSES = ['available', 'partial', 'full', 'blocked'];
const SOURCES = ['booking', 'hold', 'block', 'external'];

const labels = (keys, toKey, t) =>
  Object.fromEntries(keys.map((key) => [key, t(toKey(key))]));

export const dayStatusLabels = (t) =>
  labels(
    DAY_STATUSES,
    (status) => `partner.calendar.timeline.status.${status}`,
    t,
  );

export const sourceLabels = (t) =>
  labels(SOURCES, (source) => `partner.calendar.sources.${source}`, t);

/** Which sources touch a day: `{ booking: true, … }`. */
export const presentSources = (events = []) =>
  Object.fromEntries(
    events.map((event) => [event.sourceType.toLowerCase(), true]),
  );

// A table is reserved, not paid for by the date.
export const hasDatePrices = (unit) =>
  unit.bookable_unit_type !== 'RESTAURANT_TABLE';

/** What a day's cell says besides its status: free units, and the price. */
export function dayDetails(day, unit, { t, formatAmount }) {
  const lines = [];
  // For a single unit the status already says it all.
  if (day.inventory?.total > 1 && !day.isClosed) {
    lines.push(
      t('partner.calendar.day.free', {
        available: Math.max(day.inventory.available, 0),
        total: day.inventory.total,
      }),
    );
  }
  if (day.priceAmount && hasDatePrices(unit)) {
    lines.push(formatAmount(day.priceAmount, day.priceCurrency));
  }
  return lines;
}
