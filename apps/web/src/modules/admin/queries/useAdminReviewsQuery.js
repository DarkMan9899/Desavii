/**
 * `useAdminReviewsQuery` — wraps `GET /reviews/admin` (moderation
 * queue), cursor-paginated the same way every other admin list in this
 * app is (`useInfiniteQuery` + "Load more").
 */

import { useInfiniteQuery } from '@tanstack/react-query';
import { getAdminReviews } from '../../../api/reviews.js';

export const ADMIN_REVIEWS_LIMIT = 20;

export function useAdminReviewsQuery({
  keyword,
  moderationStatus,
  hasReports,
  hasOpenReports,
  rating,
  sort,
  limit = ADMIN_REVIEWS_LIMIT,
  enabled = true,
} = {}) {
  return useInfiniteQuery({
    queryKey: [
      'admin',
      'reviews',
      {
        keyword,
        moderationStatus,
        hasReports,
        hasOpenReports,
        rating,
        sort,
        limit,
      },
    ],
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await getAdminReviews({
        keyword: keyword || undefined,
        moderationStatus: moderationStatus || undefined,
        // `false` is a real, distinct filter value here ("all reviews",
        // as opposed to omitting the param, which the backend also
        // treats as "all") — `??`, not `||`, so it's never dropped.
        hasReports: hasReports ?? undefined,
        hasOpenReports: hasOpenReports ?? undefined,
        rating: rating || undefined,
        sort,
        limit,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
    staleTime: 30 * 1000,
    enabled,
  });
}

export default useAdminReviewsQuery;
