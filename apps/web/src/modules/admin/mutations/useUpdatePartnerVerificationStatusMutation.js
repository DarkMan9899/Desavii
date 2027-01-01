/**
 * `PATCH /partners/admin/:id/verification-status` — approve, reject or
 * send back an application. The server requires `reviewNote` for
 * `NEEDS_CHANGES`, takes it for `REJECTED` and ignores it for `APPROVED`.
 * `seenUpdatedAt` is the record's `updated_at` as the person deciding saw
 * it: the server refuses the decision when it has changed since.
 */

import { useMutation } from '@tanstack/react-query';
import { updatePartnerVerificationStatus } from '../../../api/partners.js';
import useDecisionRefresh from '../hooks/useDecisionRefresh.js';

export function useUpdatePartnerVerificationStatusMutation() {
  const refresh = useDecisionRefresh('partners');

  return useMutation({
    mutationFn: ({ id, status, reviewNote, seenUpdatedAt }) =>
      updatePartnerVerificationStatus(id, status, reviewNote, seenUpdatedAt),
    onSettled: refresh,
  });
}

export default useUpdatePartnerVerificationStatusMutation;
