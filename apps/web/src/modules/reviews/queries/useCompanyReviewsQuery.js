/**
 * `useCompanyReviewsQuery` — wraps `GET /reviews/company`: the reviews of
 * one company's listings. Each page keeps the company's own figures in
 * `meta` (`rating_average`, `review_count`, `awaiting_reply`).
 */

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listCompanyReviews } from '../../../api/reviews.js';
import reviewKeys from '../constants/queryKeys.js';

const PAGE_SIZE = 10;

/**
 * @param {{partnerId: number, rating?: string, replyStatus?: string,
 *   listingId?: string, sort?: string, limit?: number}} request - an empty filter is left out
 * @param {{enabled?: boolean}} [options]
 */
export function useCompanyReviewsQuery(
  { partnerId, limit = PAGE_SIZE, ...filters },
  { enabled = true } = {},
) {
  const { i18n } = useTranslation();
  const chosen = Object.fromEntries(
    Object.entries(filters).filter(([, value]) => Boolean(value)),
  );
  return useInfiniteQuery({
    queryKey: reviewKeys.forCompany(partnerId, {
      ...chosen,
      limit,
      // The listing names come in it.
      language: i18n.language,
    }),
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await listCompanyReviews({
        partnerId,
        ...chosen,
        limit,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
    enabled: enabled && Boolean(partnerId),
    staleTime: 30 * 1000,
  });
}

export default useCompanyReviewsQuery;
