/** Decisions already made, the newest first, page by page. */

import { useInfiniteQuery } from '@tanstack/react-query';
import { getModerationDecisions } from '../../../api/admin.js';
import { MODERATION_KEY } from '../../admin/index.js';

const PAGE_SIZE = 20;
const STALE_AFTER_MS = 30 * 1000;

/**
 * @param {{subject?: string, targetId?: number, decision?: string,
 *   isOwn?: boolean, dateFrom?: string, dateTo?: string, limit?: number}}
 *   request - an empty value is not asked about
 */
export default function useModerationDecisionsQuery({
  limit = PAGE_SIZE,
  ...filters
} = {}) {
  const params = Object.fromEntries(
    Object.entries({ ...filters, limit }).filter(([, value]) => value),
  );
  return useInfiniteQuery({
    queryKey: [MODERATION_KEY, 'decisions', params],
    queryFn: async ({ pageParam }) => {
      const { data, meta } = await getModerationDecisions({
        ...params,
        cursor: pageParam ?? undefined,
      });
      return { results: data, meta };
    },
    initialPageParam: null,
    getNextPageParam: (lastPage) => lastPage.meta?.next_cursor ?? undefined,
    staleTime: STALE_AFTER_MS,
  });
}
