import { useInfiniteQuery } from '@tanstack/react-query';
import { listManagers } from '../../../api/managers.js';
import managersKeys from '../constants/queryKeys.js';

/** `GET /managers/admin` — everyone with the Manager role, page by page (Admin). */
export function useManagersQuery(filters = {}) {
  return useInfiniteQuery({
    queryKey: managersKeys.admin.list(filters),
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await listManagers({
        ...filters,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
  });
}

export default useManagersQuery;
