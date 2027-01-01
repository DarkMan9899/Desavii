/**
 * The days between two chosen dates. The days on screen are already loaded;
 * a period that began in another month is asked for on its own.
 */

import { addDays } from './calendarDateGrid.js';
import { daysBetween } from './inventorySpan.js';
import useCalendarDays from './useCalendarDays.js';

export default function useSelectedDays({ listingId, unitId, dates, days }) {
  const chosen = Array.from(
    { length: daysBetween(dates.from, dates.to) + 1 },
    (_, index) => addDays(dates.from, index),
  );
  const isOnScreen = chosen.every((date) => days[date]);
  const elsewhere = useCalendarDays({
    listingId,
    unitId,
    from: isOnScreen ? undefined : dates.from,
    to: isOnScreen ? undefined : dates.to,
  });
  const source = isOnScreen ? days : elsewhere.days;
  return chosen.map((date) => source[date]).filter(Boolean);
}
