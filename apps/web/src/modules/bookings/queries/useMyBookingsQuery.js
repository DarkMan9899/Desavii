/**
 * `useMyBookingsQuery` — wraps `GET /bookings` for the signed-in customer:
 * one group of their bookings at a time (`customerBookings.js`), in the
 * order asked for. Listing names come in the interface language, so it is
 * part of the key.
 */

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listMyBookings } from '../../../api/bookings.js';
import bookingKeys from '../constants/queryKeys.js';

export const MY_BOOKINGS_LIMIT = 10;

export function useMyBookingsQuery({
  group,
  status,
  sort,
  limit = MY_BOOKINGS_LIMIT,
} = {}) {
  const { i18n } = useTranslation();
  const filters = { group, status, sort, limit };

  return useInfiniteQuery({
    queryKey: bookingKeys.list({ ...filters, language: i18n.language }),
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await listMyBookings({
        ...filters,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
    staleTime: 30 * 1000,
  });
}

export default useMyBookingsQuery;
