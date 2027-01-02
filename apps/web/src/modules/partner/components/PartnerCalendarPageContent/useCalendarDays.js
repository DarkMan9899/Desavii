/**
 * Each day of one unit, as guests would find it: whether it can be booked,
 * how many units are left and what takes the others, and the day's price.
 * Asks for nothing until it knows the unit and the dates.
 */

import { useMemo } from 'react';
import { useListingCalendarQuery } from '../../../listings/index.js';
import { useUnitBreakdownQuery } from '../../../availability/index.js';
import { resolveAuthoritativeDayStatus } from './resolveDayStatus.js';

export default function useCalendarDays({ listingId, unitId, from, to }) {
  const calendar = useListingCalendarQuery(listingId, unitId, { from, to });
  const breakdown = useUnitBreakdownQuery(unitId, from, to);

  const days = useMemo(() => {
    const inventoryByDate = new Map(
      (breakdown.data ?? []).map((day) => [day.date, day]),
    );
    return Object.fromEntries(
      (calendar.data ?? []).map((day) => {
        const inventory = inventoryByDate.get(day.date);
        return [
          day.date,
          {
            isClosed: day.status === 'BLOCKED',
            status: resolveAuthoritativeDayStatus(day.status, inventory),
            inventory,
            priceAmount: day.price_amount,
            priceCurrency: day.price_currency,
          },
        ];
      }),
    );
  }, [calendar.data, breakdown.data]);

  return {
    days,
    isPending: calendar.isPending || breakdown.isPending,
    isError: calendar.isError || breakdown.isError,
    refetch: () => Promise.all([calendar.refetch(), breakdown.refetch()]),
  };
}
