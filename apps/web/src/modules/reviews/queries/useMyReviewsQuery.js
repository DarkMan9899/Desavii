/**
 * `useMyReviewsQuery` — wraps `GET /reviews/mine`: what the signed-in
 * person wrote, newest first. Listing names come in the interface language,
 * so it is part of the key.
 */

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { listMyReviews } from '../../../api/reviews.js';
import reviewKeys from '../constants/queryKeys.js';

const PAGE_SIZE = 10;

export function useMyReviewsQuery() {
  const { i18n } = useTranslation();
  return useInfiniteQuery({
    queryKey: reviewKeys.mine({ limit: PAGE_SIZE, language: i18n.language }),
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await listMyReviews({
        limit: PAGE_SIZE,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
    staleTime: 30 * 1000,
  });
}

export default useMyReviewsQuery;
