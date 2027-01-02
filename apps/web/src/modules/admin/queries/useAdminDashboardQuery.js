/**
 * `useAdminDashboardQuery` — wraps `GET /admin/dashboard`. The figures of
 * the period shown before stay until the new ones arrive. `staleTime` is
 * short: an administrator expects the waiting work to be close to live.
 */

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getDashboard } from '../../../api/admin.js';

/** @param {{range: string, from?: string, to?: string}} period */
export function useAdminDashboardQuery(period) {
  return useQuery({
    queryKey: ['admin', 'dashboard', period],
    queryFn: async () => {
      const { data } = await getDashboard(period);
      return data;
    },
    placeholderData: keepPreviousData,
    staleTime: 30 * 1000,
  });
}

export default useAdminDashboardQuery;
