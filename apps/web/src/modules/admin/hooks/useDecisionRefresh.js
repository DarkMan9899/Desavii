/**
 * After a decision about a listing, a company or a review, asks again for
 * everything that shows the record or counts it: its lists and its own
 * page, the audit history, and what the Moderator Workspace shows of the
 * queues and the decisions.
 *
 * Also after a refused one: a refusal usually means that somebody else has
 * decided meanwhile, and the page must stop offering what is no longer
 * possible.
 */

import { useCallback } from 'react';
import { useQueryClient } from '@tanstack/react-query';

/** The first part of the key of every query about moderation as a whole. */
export const MODERATION_KEY = 'moderation';

/** @param {'listings'|'partners'|'reviews'} records */
export default function useDecisionRefresh(records) {
  const queryClient = useQueryClient();
  return useCallback(() => {
    [['admin', records], ['admin', 'audit-logs'], [MODERATION_KEY]].forEach(
      (queryKey) => queryClient.invalidateQueries({ queryKey }),
    );
  }, [queryClient, records]);
}
