/**
 * `PATCH /listings/admin/:id/moderation-status` — approve, reject or flag,
 * with optional notes.
 * `seenUpdatedAt` is the record's `updated_at` as the person deciding saw
 * it: the server refuses the decision when it has changed since.
 */

import { useMutation } from '@tanstack/react-query';
import { updateListingModerationStatus } from '../../../api/listings.js';
import useDecisionRefresh from '../hooks/useDecisionRefresh.js';

export function useUpdateListingModerationStatusMutation() {
  const refresh = useDecisionRefresh('listings');

  return useMutation({
    mutationFn: ({ id, status, notes, seenUpdatedAt }) =>
      updateListingModerationStatus(id, status, notes, seenUpdatedAt),
    onSettled: refresh,
  });
}

export default useUpdateListingModerationStatusMutation;
