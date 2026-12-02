/**
 * `useSubmitListingForReviewMutation` — wraps
 * `POST /listings/:id/submit-for-review` (Phase A1). A partner's (or an
 * assigned manager's) only way toward going live: DRAFT or UNPUBLISHED →
 * PENDING_REVIEW, after which a moderator decides. The server re-runs the
 * full readiness check against the listing as stored at that moment and
 * rejects with a 422 carrying structured readiness issues
 * (`{ field, issue, section, severity, blocking, params }[]`).
 *
 * On settle the listing and its readiness are re-read whatever the
 * outcome: a refusal may mean the stored listing changed (another tab, a
 * moderator), and the returned promise keeps `isPending` true until that
 * refetch lands — the UI never shows a stale status after a submit.
 */

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { submitListingForReview } from '../../../api/listings.js';
import listingKeys from '../constants/queryKeys.js';

export const SUBMIT_LISTING_MUTATION_KEY = Object.freeze([
  ...listingKeys.all,
  'submitForReview',
]);

export function useSubmitListingForReviewMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationKey: SUBMIT_LISTING_MUTATION_KEY,
    // `publicationPeriodDays` is only consulted at a listing's first
    // lifecycle-managed submission; the server ignores it afterwards.
    mutationFn: ({ id, publicationPeriodDays }) =>
      submitListingForReview(id, { publicationPeriodDays }),
    onSettled: (_data, _error, { id }) =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: listingKeys.detail(id) }),
        queryClient.invalidateQueries({ queryKey: listingKeys.mines() }),
      ]),
  });
}

export default useSubmitListingForReviewMutation;
