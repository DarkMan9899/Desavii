import { useInfiniteQuery } from '@tanstack/react-query';
import { getAdminPosts } from '../../../api/blog.js';
import blogKeys from '../constants/queryKeys.js';

/** `GET /blog/admin/posts`, page by page, the last changed first (`blog.manage`). */
export function useAdminPostPagesQuery({ status, search } = {}) {
  return useInfiniteQuery({
    queryKey: [...blogKeys.admin.list({ status, search }), 'pages'],
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await getAdminPosts({
        status: status || undefined,
        search: search || undefined,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
  });
}

export default useAdminPostPagesQuery;
