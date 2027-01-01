/**
 * `useBookingHistoryQuery` — wraps `GET /bookings/:id/history`: every
 * status a booking went through, the oldest first.
 */

import { useQuery } from '@tanstack/react-query';
import { getBookingHistory } from '../../../api/bookings.js';
import bookingKeys from '../constants/queryKeys.js';

export function useBookingHistoryQuery(id) {
  return useQuery({
    queryKey: bookingKeys.history(id),
    queryFn: async () => {
      const { data } = await getBookingHistory(id);
      return data;
    },
    enabled: Boolean(id),
  });
}

export default useBookingHistoryQuery;
