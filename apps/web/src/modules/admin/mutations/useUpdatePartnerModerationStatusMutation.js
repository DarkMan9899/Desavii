/**
 * `PATCH /partners/admin/:id/moderation-status` — hide the company
 * (`FLAGGED`, with the `reviewNote` its owner reads) or show it again
 * (`APPROVED`).
 * `seenUpdatedAt` is the record's `updated_at` as the person deciding saw
 * it: the server refuses the decision when it has changed since.
 */

import { useMutation } from '@tanstack/react-query';
import { updatePartnerModerationStatus } from '../../../api/partners.js';
import useDecisionRefresh from '../hooks/useDecisionRefresh.js';

export function useUpdatePartnerModerationStatusMutation() {
  const refresh = useDecisionRefresh('partners');

  return useMutation({
    mutationFn: ({ id, status, reviewNote, seenUpdatedAt }) =>
      updatePartnerModerationStatus(id, status, reviewNote, seenUpdatedAt),
    onSettled: refresh,
  });
}

export default useUpdatePartnerModerationStatusMutation;
