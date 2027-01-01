import { useQuery } from '@tanstack/react-query';
import { listMyBookings } from '../../../api/bookings.js';
import bookingKeys from '../constants/queryKeys.js';

// The largest page `GET /bookings` gives.
const PAGE_SIZE = 100;

async function fetchAll(filters, cursor = undefined, loaded = []) {
  const { data, meta } = await listMyBookings({
    ...filters,
    limit: PAGE_SIZE,
    cursor,
  });
  const bookings = [...loaded, ...data];
  return meta?.next_cursor
    ? fetchAll(filters, meta.next_cursor, bookings)
    : bookings;
}

/**
 * `GET /bookings?partnerId=&unitId=&from=&to=` — every booking that touches
 * one unit in the calendar's dates. All pages: a busy tour or restaurant can
 * pass one page in a month, and a day without its bookings would look free.
 */
export function useUnitBookingsQuery(partnerId, unitId, from, to) {
  const filters = { partnerId, unitId, from, to };
  return useQuery({
    queryKey: bookingKeys.list(filters),
    queryFn: () => fetchAll(filters),
    enabled: Boolean(partnerId && unitId && from && to),
    staleTime: 10_000,
  });
}

export default useUnitBookingsQuery;
