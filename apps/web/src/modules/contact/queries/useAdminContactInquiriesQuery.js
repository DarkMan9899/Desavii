import { useInfiniteQuery } from '@tanstack/react-query';
import { getAdminContactInquiries } from '../../../api/contact.js';
import contactKeys from '../constants/queryKeys.js';

/** `GET /contact/admin` — the Admin inbox, page by page (`contact.manage`). */
export function useAdminContactInquiriesQuery(filters = {}) {
  return useInfiniteQuery({
    queryKey: contactKeys.admin.list(filters),
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await getAdminContactInquiries({
        ...filters,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
  });
}

export default useAdminContactInquiriesQuery;
