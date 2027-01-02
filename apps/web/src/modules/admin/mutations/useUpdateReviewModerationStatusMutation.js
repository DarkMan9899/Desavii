/**
 * `PATCH /reviews/admin/:id/moderation-status` — approve or reject, with
 * optional notes.
 * `seenUpdatedAt` is the record's `updated_at` as the person deciding saw
 * it: the server refuses the decision when it has changed since.
 */

import { useMutation } from '@tanstack/react-query';
import { updateReviewModerationStatus } from '../../../api/reviews.js';
import useDecisionRefresh from '../hooks/useDecisionRefresh.js';

export function useUpdateReviewModerationStatusMutation() {
  const refresh = useDecisionRefresh('reviews');

  return useMutation({
    mutationFn: ({ id, status, notes, seenUpdatedAt }) =>
      updateReviewModerationStatus(id, status, notes, seenUpdatedAt),
    onSettled: refresh,
  });
}

export default useUpdateReviewModerationStatusMutation;
