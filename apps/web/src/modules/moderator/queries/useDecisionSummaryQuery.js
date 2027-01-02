/** The decisions of a period, counted by subject and result. */

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { getModerationDecisionSummary } from '../../../api/admin.js';
import { MODERATION_KEY } from '../../admin/index.js';

const STALE_AFTER_MS = 30 * 1000;

/** @param {{range: string, from?: string, to?: string}} period */
export default function useDecisionSummaryQuery(period) {
  return useQuery({
    queryKey: [MODERATION_KEY, 'summary', period],
    queryFn: async () => {
      const { data } = await getModerationDecisionSummary(period);
      return data;
    },
    placeholderData: keepPreviousData,
    staleTime: STALE_AFTER_MS,
  });
}
